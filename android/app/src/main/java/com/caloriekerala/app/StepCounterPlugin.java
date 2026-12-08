package com.caloriekerala.app;

import android.Manifest;
import android.content.Context;
import android.content.SharedPreferences;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.os.Build;

import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

@CapacitorPlugin(
    name = "StepCounter",
    permissions = {
        @Permission(
            alias = "activityRecognition",
            strings = { Manifest.permission.ACTIVITY_RECOGNITION }
        )
    }
)
public class StepCounterPlugin extends Plugin implements SensorEventListener {

    private static final String PREFS_NAME = "CalorieKeralaSteps";
    private static final String KEY_DATE = "baseline_date";
    private static final String KEY_BASELINE = "baseline_total";
    private static final String KEY_LAST_TOTAL = "last_sensor_total";
    private static final String KEY_CARRIED = "carried_steps";
    private static final String KEY_TODAY_STEPS = "today_steps";

    private SensorManager sensorManager;
    private Sensor stepSensor;
    private String sensorType = "none";
    private boolean isListening = false;

    @Override
    public void load() {
        sensorManager = (SensorManager) getContext().getSystemService(Context.SENSOR_SERVICE);
        if (sensorManager != null) {
            stepSensor = sensorManager.getDefaultSensor(Sensor.TYPE_STEP_COUNTER);
            if (stepSensor != null) {
                sensorType = "step_counter";
            } else {
                stepSensor = sensorManager.getDefaultSensor(Sensor.TYPE_STEP_DETECTOR);
                if (stepSensor != null) {
                    sensorType = "step_detector";
                }
            }
        }
    }

    private boolean hasStepPermission() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            return true;
        }
        return getPermissionState("activityRecognition") == PermissionState.GRANTED;
    }

    private String todayKey() {
        return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
    }

    private SharedPreferences prefs() {
        return getContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
    }

    private int getStoredTodaySteps() {
        SharedPreferences p = prefs();
        String today = todayKey();
        String savedDate = p.getString(KEY_DATE, "");
        if (!today.equals(savedDate)) {
            p.edit()
                .putString(KEY_DATE, today)
                .putFloat(KEY_BASELINE, -1f)
                .putFloat(KEY_LAST_TOTAL, -1f)
                .putInt(KEY_CARRIED, 0)
                .putInt(KEY_TODAY_STEPS, 0)
                .apply();
            return 0;
        }
        return p.getInt(KEY_TODAY_STEPS, 0);
    }

    private JSObject buildStatus(int steps) {
        JSObject ret = new JSObject();
        ret.put("steps", steps);
        ret.put("sensorAvailable", stepSensor != null);
        ret.put("permissionGranted", hasStepPermission());
        ret.put("sensorType", sensorType);
        return ret;
    }

    @PluginMethod
    public void checkPermission(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("granted", hasStepPermission());
        call.resolve(ret);
    }

    @PluginMethod
    public void requestPermission(PluginCall call) {
        if (hasStepPermission()) {
            JSObject ret = new JSObject();
            ret.put("granted", true);
            call.resolve(ret);
            return;
        }
        requestPermissionForAlias("activityRecognition", call, "permissionCallback");
    }

    @PermissionCallback
    private void permissionCallback(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("granted", hasStepPermission());
        call.resolve(ret);
    }

    @PluginMethod
    public void getTodaySteps(PluginCall call) {
        int steps = getStoredTodaySteps();
        call.resolve(buildStatus(steps));
    }

    @PluginMethod
    public void startListening(PluginCall call) {
        if (!hasStepPermission()) {
            call.reject("Activity recognition permission not granted");
            return;
        }
        if (sensorManager != null && stepSensor != null && !isListening) {
            sensorManager.registerListener(this, stepSensor, SensorManager.SENSOR_DELAY_UI);
            isListening = true;
        }
        call.resolve(buildStatus(getStoredTodaySteps()));
    }

    @PluginMethod
    public void stopListening(PluginCall call) {
        unregisterSensor();
        call.resolve();
    }

    private void unregisterSensor() {
        if (sensorManager != null && isListening) {
            sensorManager.unregisterListener(this);
            isListening = false;
        }
    }

    @Override
    protected void handleOnDestroy() {
        unregisterSensor();
        super.handleOnDestroy();
    }

    @Override
    public void onSensorChanged(SensorEvent event) {
        if (event == null || event.values == null || event.values.length == 0) return;

        SharedPreferences p = prefs();
        String today = todayKey();
        String savedDate = p.getString(KEY_DATE, "");

        if (event.sensor.getType() == Sensor.TYPE_STEP_COUNTER) {
            float totalSinceBoot = event.values[0];
            float baseline = p.getFloat(KEY_BASELINE, -1f);
            float lastTotal = p.getFloat(KEY_LAST_TOTAL, -1f);
            int carried = p.getInt(KEY_CARRIED, 0);
            int prevToday = p.getInt(KEY_TODAY_STEPS, 0);

            if (!today.equals(savedDate)) {
                baseline = totalSinceBoot;
                carried = 0;
            } else if (baseline < 0f) {
                baseline = totalSinceBoot;
            } else if (lastTotal >= 0f && totalSinceBoot < lastTotal) {
                // Device rebooted mid-day; preserve accumulated steps
                carried = prevToday;
                baseline = 0f;
            }

            int todaySteps = carried + Math.max(0, Math.round(totalSinceBoot - baseline));
            p.edit()
                .putString(KEY_DATE, today)
                .putFloat(KEY_BASELINE, baseline)
                .putFloat(KEY_LAST_TOTAL, totalSinceBoot)
                .putInt(KEY_CARRIED, carried)
                .putInt(KEY_TODAY_STEPS, todaySteps)
                .apply();

            notifyListeners("stepCountChanged", buildStatus(todaySteps));
        } else if (event.sensor.getType() == Sensor.TYPE_STEP_DETECTOR) {
            int current = today.equals(savedDate) ? p.getInt(KEY_TODAY_STEPS, 0) : 0;
            int updated = current + Math.max(1, Math.round(event.values[0]));
            p.edit()
                .putString(KEY_DATE, today)
                .putInt(KEY_TODAY_STEPS, updated)
                .apply();

            notifyListeners("stepCountChanged", buildStatus(updated));
        }
    }

    @Override
    public void onAccuracyChanged(Sensor sensor, int accuracy) {
        // Not needed
    }
}
