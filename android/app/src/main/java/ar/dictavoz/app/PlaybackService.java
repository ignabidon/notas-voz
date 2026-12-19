package ar.dictavoz.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.ServiceInfo;
import android.graphics.drawable.Icon;
import android.media.AudioManager;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import androidx.core.app.ServiceCompat;
import androidx.core.content.ContextCompat;

/**
 * Servicio en primer plano de tipo mediaPlayback para que el audio de una nota siga sonando en
 * segundo plano. La notificación no muestra título ni texto de las notas.
 * {@link #show} y {@link #hide} se llaman desde el hilo principal.
 */
public final class PlaybackService extends Service {
    private static final String ACTION_START = "ar.dictavoz.app.REPRODUCIR";
    private static final String ACTION_TOGGLE = "ar.dictavoz.app.ALTERNAR";
    private static final String ACTION_STOP = "ar.dictavoz.app.CORTAR";
    private static final String CHANNEL = "reproduccion";
    private static final int ID = 42;
    /** Los audios duran como máximo 15 minutos. */
    private static final long WAKE_MAX_MS = 20 * 60 * 1000L;

    private static PlaybackService running;
    private static boolean wanted, paused;
    private PowerManager.WakeLock wake;

    /** Al desconectar los auriculares, pausar antes de que la voz salga por el parlante. */
    private final BroadcastReceiver noisy = new BroadcastReceiver() {
        @Override public void onReceive(Context context, Intent intent) {
            if (AudioManager.ACTION_AUDIO_BECOMING_NOISY.equals(intent.getAction())) Playback.send("dictavozPlaybackPause");
        }
    };

    static void show(Context context, boolean isPaused) {
        wanted = true;
        paused = isPaused;
        if (running == null) {
            ContextCompat.startForegroundService(context, new Intent(context, PlaybackService.class).setAction(ACTION_START));
            return;
        }
        ((NotificationManager) context.getSystemService(NOTIFICATION_SERVICE)).notify(ID, running.notification());
        running.holdCpu(!isPaused);
    }

    static void hide(Context context) {
        wanted = false;
        if (running != null) {
            running = null;   // onDestroy llega después: un show() inmediato tiene que arrancar otro servicio
            context.stopService(new Intent(context, PlaybackService.class));
        }
    }

    @Override public IBinder onBind(Intent intent) { return null; }

    @Override public void onCreate() {
        super.onCreate();
        ContextCompat.registerReceiver(this, noisy, new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY),
                ContextCompat.RECEIVER_NOT_EXPORTED);
    }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent == null ? null : intent.getAction();
        if (ACTION_TOGGLE.equals(action) || ACTION_STOP.equals(action)) {
            Playback.send(ACTION_TOGGLE.equals(action) ? "dictavozPlaybackToggle" : "dictavozPlaybackStop");
            if (running == null) stopSelf();
            return START_NOT_STICKY;
        }
        if (!ACTION_START.equals(action)) {
            stopSelf();
            return START_NOT_STICKY;
        }
        try {
            ServiceCompat.startForeground(this, ID, notification(),
                    Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q ? ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK : 0);
        } catch (RuntimeException e) {
            stopSelf();
            return START_NOT_STICKY;
        }
        running = this;
        if (!wanted) stopSelf();
        else holdCpu(!paused);
        return START_NOT_STICKY;
    }

    /** Entre una parte y la siguiente hay que descifrar: el procesador no puede dormirse. */
    private void holdCpu(boolean hold) {
        if (wake == null) {
            wake = ((PowerManager) getSystemService(POWER_SERVICE)).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "DictaVoz:reproduccion");
            wake.setReferenceCounted(false);
        }
        if (hold) wake.acquire(WAKE_MAX_MS);
        else if (wake.isHeld()) wake.release();
    }

    private PendingIntent action(int code, String name) {
        return PendingIntent.getService(this, code, new Intent(this, PlaybackService.class).setAction(name),
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private Notification notification() {
        NotificationManager manager = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        Notification.Builder builder;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            manager.createNotificationChannel(new NotificationChannel(CHANNEL, "Reproducción de audio", NotificationManager.IMPORTANCE_LOW));
            builder = new Notification.Builder(this, CHANNEL);
        } else {
            builder = new Notification.Builder(this);
        }
        PendingIntent open = PendingIntent.getActivity(this, 0,
                new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        builder.setSmallIcon(R.drawable.ic_dictavoz_monochrome)
                .setContentTitle(paused ? "Audio en pausa" : "Reproduciendo un audio")
                .setContentText("DictaVoz")
                .setContentIntent(open)
                // Estilo de reproductor: «Pausar/Reanudar» (0) y «Detener» (1) se ven sin expandir la notificación.
                .addAction(new Notification.Action.Builder(Icon.createWithResource(this, R.drawable.ic_dictavoz_monochrome),
                        paused ? "Reanudar" : "Pausar", action(2, ACTION_TOGGLE)).build())
                .addAction(new Notification.Action.Builder(Icon.createWithResource(this, R.drawable.ic_dictavoz_monochrome),
                        "Detener", action(3, ACTION_STOP)).build())
                .setStyle(new Notification.MediaStyle().setShowActionsInCompactView(0, 1))
                .setOngoing(true)
                .setOnlyAlertOnce(true);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) builder.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE);
        return builder.build();
    }

    @Override public void onTaskRemoved(Intent rootIntent) { stopSelf(); }

    @Override public void onDestroy() {
        unregisterReceiver(noisy);
        if (wake != null && wake.isHeld()) wake.release();
        wake = null;
        if (running == this) running = null;
        super.onDestroy();
    }
}
