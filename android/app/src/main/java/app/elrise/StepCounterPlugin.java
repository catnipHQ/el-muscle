package app.elrise;

import android.Manifest;
import android.content.Context;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;

import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.util.ArrayList;
import java.util.List;

/**
 * Contador de passos do próprio celular (Sensor.TYPE_STEP_COUNTER).
 *
 * O sensor é de hardware e conta mesmo com a tela bloqueada e o app em segundo plano:
 * o valor é cumulativo desde que o aparelho ligou, então o app web só guarda o valor
 * no início e soma a diferença sempre que lê de novo. Passos dados enquanto o JavaScript
 * estava congelado entram na próxima leitura.
 */
@CapacitorPlugin(
    name = "StepCounter",
    permissions = {
        @Permission(alias = "activity", strings = { Manifest.permission.ACTIVITY_RECOGNITION }),
        @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS }),
    }
)
public class StepCounterPlugin extends Plugin {

    private SensorManager sensorManager;
    private Sensor sensor;
    private SensorEventListener listener;
    private Long lastCount = null;
    private final Handler handler = new Handler(Looper.getMainLooper());

    @Override
    public void load() {
        sensorManager = (SensorManager) getContext().getSystemService(Context.SENSOR_SERVICE);
        sensor = sensorManager != null ? sensorManager.getDefaultSensor(Sensor.TYPE_STEP_COUNTER) : null;
    }

    @PluginMethod
    public void isAvailable(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("available", sensor != null);
        call.resolve(ret);
    }

    /** Pede "Atividade física" (Android 10+) e notificações (Android 13+, exigidas pelo GPS em segundo plano). */
    @PluginMethod
    public void ensurePermissions(PluginCall call) {
        List<String> missing = new ArrayList<>();
        if (needsActivity() && getPermissionState("activity") != PermissionState.GRANTED) missing.add("activity");
        if (needsNotifications() && getPermissionState("notifications") != PermissionState.GRANTED) missing.add("notifications");
        if (missing.isEmpty()) {
            call.resolve(permissionResult());
            return;
        }
        requestPermissionForAliases(missing.toArray(new String[0]), call, "permissionsDone");
    }

    @PermissionCallback
    private void permissionsDone(PluginCall call) {
        call.resolve(permissionResult());
    }

    @PluginMethod
    public void start(PluginCall call) {
        if (sensor == null) {
            call.reject("Este celular não tem contador de passos.", "UNAVAILABLE");
            return;
        }
        if (needsActivity() && getPermissionState("activity") != PermissionState.GRANTED) {
            call.reject("Permissão de atividade física negada.", "NOT_AUTHORIZED");
            return;
        }
        if (listener == null) {
            listener = new SensorEventListener() {
                @Override
                public void onSensorChanged(SensorEvent event) {
                    lastCount = (long) event.values[0];
                }

                @Override
                public void onAccuracyChanged(Sensor s, int accuracy) {}
            };
            // Latência máxima de 10 s: o sensor agrupa os passos e entrega em lote, poupando bateria.
            sensorManager.registerListener(listener, sensor, SensorManager.SENSOR_DELAY_NORMAL, 10_000_000);
        }
        call.resolve();
    }

    /** Valor cumulativo atual do sensor (ou null se ainda não chegou nenhuma leitura). */
    @PluginMethod
    public void getCount(PluginCall call) {
        if (listener == null) {
            call.resolve(countResult());
            return;
        }
        // Pede ao sensor para entregar o que está agrupado antes de responder
        sensorManager.flush(listener);
        handler.postDelayed(() -> call.resolve(countResult()), 250);
    }

    @PluginMethod
    public void stop(PluginCall call) {
        unregister();
        call.resolve();
    }

    @Override
    protected void handleOnDestroy() {
        unregister();
    }

    private void unregister() {
        if (listener != null && sensorManager != null) sensorManager.unregisterListener(listener);
        listener = null;
        lastCount = null;
    }

    private boolean needsActivity() {
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q;
    }

    private boolean needsNotifications() {
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU;
    }

    private JSObject countResult() {
        JSObject ret = new JSObject();
        if (lastCount == null) ret.put("count", JSObject.NULL);
        else ret.put("count", lastCount);
        return ret;
    }

    private JSObject permissionResult() {
        JSObject ret = new JSObject();
        ret.put("activity", !needsActivity() || getPermissionState("activity") == PermissionState.GRANTED);
        ret.put("notifications", !needsNotifications() || getPermissionState("notifications") == PermissionState.GRANTED);
        return ret;
    }
}
