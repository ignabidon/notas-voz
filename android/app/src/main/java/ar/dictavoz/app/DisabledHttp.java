package ar.dictavoz.app;

import com.getcapacitor.Plugin;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Reemplaza el plugin HTTP nativo de Capacitor por uno sin métodos: DictaVoz no hace pedidos por el
 * puente (los modelos se descargan en {@link ModelManager}). Se registra con el mismo nombre.
 */
@CapacitorPlugin(name = "CapacitorHttp")
public class DisabledHttp extends Plugin {}
