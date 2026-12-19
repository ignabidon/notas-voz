package ar.dictavoz.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;
import androidx.core.content.ContextCompat;

/**
 * Servicio en primer plano de tipo micrófono: mientras hay una grabación, Android deja seguir
 * captando con la pantalla apagada o la app en segundo plano. No toca el audio ni el texto:
 * la captura sigue en la app. La notificación no muestra contenido de las notas.
 * {@link #show}, {@link #update} y {@link #hide} se llaman desde el hilo principal.
 */
public final class RecordingService extends Service {
    private static final String ACTION_START = "ar.dictavoz.app.GRABAR";
    private static final String ACTION_STOP = "ar.dictavoz.app.DETENER";
    private static final String CHANNEL = "grabacion";
    private static final int ID = 41;
    /** Tope de seguridad para que el procesador no quede despierto indefinidamente. */
    private static final long WAKE_MAX_MS = 6 * 60 * 60 * 1000L;

    private static RecordingService running;
    private static boolean wanted, paused, silenced;
    private PowerManager.WakeLock wake;

    static void show(Context context, boolean isPaused, boolean isSilenced) {
        wanted = true;
        paused = isPaused;
        silenced = isSilenced;
        if (running != null) update(context, isPaused, isSilenced);
        else ContextCompat.startForegroundService(context, new Intent(context, RecordingService.class).setAction(ACTION_START));
    }

    static void update(Context context, boolean isPaused, boolean isSilenced) {
        paused = isPaused;
        silenced = isSilenced;
        if (running != null) ((NotificationManager) context.getSystemService(NOTIFICATION_SERVICE)).notify(ID, running.notification());
    }

    static void hide(Context context) {
        wanted = false;
        // Si todavía no arrancó, se apaga solo en onStartCommand (detenerlo antes haría caer la app).
        if (running != null) {
            running = null;   // onDestroy llega después: un show() inmediato tiene que arrancar otro servicio
            context.stopService(new Intent(context, RecordingService.class));
        }
    }

    @Override public IBinder onBind(Intent intent) { return null; }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && ACTION_STOP.equals(intent.getAction())) {
            Recording.requestStop();
            return START_NOT_STICKY;
        }
        if (intent == null || !ACTION_START.equals(intent.getAction())) {
            stopSelf();
            return START_NOT_STICKY;
        }
        try {
            ServiceCompat.startForeground(this, ID, notification(),
                    Build.VERSION.SDK_INT >= Build.VERSION_CODES.R ? ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE : 0);
        } catch (RuntimeException e) {
            stopSelf();
            return START_NOT_STICKY;
        }
        running = this;
        if (!wanted) {
            stopSelf();
            return START_NOT_STICKY;
        }
        if (wake == null) {
            PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
            wake = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "DictaVoz:grabacion");
            wake.setReferenceCounted(false);
            wake.acquire(WAKE_MAX_MS);
        }
        return START_NOT_STICKY;
    }

    private Notification notification() {
        NotificationManager manager = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            manager.createNotificationChannel(new NotificationChannel(CHANNEL, "Grabación en curso", NotificationManager.IMPORTANCE_LOW));
        }
        int flags = PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT;
        PendingIntent open = PendingIntent.getActivity(this, 0,
                new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP), flags);
        PendingIntent stop = PendingIntent.getService(this, 1,
                new Intent(this, RecordingService.class).setAction(ACTION_STOP), flags);
        return new NotificationCompat.Builder(this, CHANNEL)
                .setSmallIcon(R.drawable.ic_dictavoz_monochrome)
                .setContentTitle(silenced ? "⚠ Micrófono silenciado" : paused ? "Grabación en pausa" : "DictaVoz está grabando")
                .setContentText(silenced ? "Otra app o el sistema lo está bloqueando" : "Tocá para volver a la app")
                .setContentIntent(open)
                .addAction(0, "Detener", stop)
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
                .build();
    }

    /** Si se quita la app de recientes no queda quién reciba el audio: se apaga el servicio. */
    @Override public void onTaskRemoved(Intent rootIntent) { stopSelf(); }

    @Override public void onDestroy() {
        if (wake != null && wake.isHeld()) wake.release();
        wake = null;
        if (running == this) running = null;
        super.onDestroy();
    }
}
