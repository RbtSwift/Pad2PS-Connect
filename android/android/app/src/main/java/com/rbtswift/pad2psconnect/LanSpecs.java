package com.rbtswift.pad2psconnect;

import android.app.ActivityManager;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.os.BatteryManager;
import android.os.Build;
import android.os.Environment;
import android.os.StatFs;
import android.util.DisplayMetrics;
import android.view.WindowManager;

import org.json.JSONException;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/** Leitura real de hardware do Android (Build, ActivityManager, StatFs, BatteryManager). */
final class LanSpecs {
    private LanSpecs() {
    }

    static String formatBytes(long bytes) {
        if (bytes <= 0) return null;
        String[] units = {"B", "KB", "MB", "GB", "TB"};
        double value = bytes;
        int unit = 0;
        while (value >= 1024 && unit < units.length - 1) {
            value /= 1024;
            unit++;
        }
        return String.format(Locale.US, unit == 0 ? "%.0f %s" : "%.1f %s", value, units[unit]);
    }

    static String osLabel() {
        return "Android " + Build.VERSION.RELEASE + " (API " + Build.VERSION.SDK_INT + ")";
    }

    static String kindLabel() {
        return Build.VERSION.SDK_INT >= 21 ? "phone" : "phone";
    }

    static JSONObject battery(Context context) {
        JSONObject result = new JSONObject();
        int percentage = -1;
        boolean charging = false;
        try {
            BatteryManager manager = (BatteryManager) context.getSystemService(Context.BATTERY_SERVICE);
            if (manager != null) {
                percentage = manager.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY);
                charging = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && manager.isCharging();
            }
        } catch (Exception ignored) {
        }
        if (percentage < 0 || percentage > 100) {
            try {
                Intent status = context.registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
                if (status != null) {
                    int level = status.getIntExtra(BatteryManager.EXTRA_LEVEL, -1);
                    int scale = status.getIntExtra(BatteryManager.EXTRA_SCALE, 100);
                    if (level >= 0 && scale > 0) percentage = Math.round(level * 100f / scale);
                    int state = status.getIntExtra(BatteryManager.EXTRA_STATUS, -1);
                    charging = state == BatteryManager.BATTERY_STATUS_CHARGING
                            || state == BatteryManager.BATTERY_STATUS_FULL;
                }
            } catch (Exception ignored) {
            }
        }
        try {
            result.put("percentage", percentage >= 0 && percentage <= 100 ? percentage : JSONObject.NULL);
            result.put("charging", charging);
        } catch (JSONException ignored) {
        }
        return result;
    }

    static JSONObject localSpecs(Context context, String deviceId, String deviceName) {
        JSONObject mobile = new JSONObject();
        try {
            String manufacturer = Build.MANUFACTURER == null ? "" : Build.MANUFACTURER;
            String model = Build.MODEL == null ? "" : Build.MODEL;
            String modelLabel = (manufacturer + " " + model).trim();
            if (modelLabel.length() > 0) {
                modelLabel = Character.toUpperCase(modelLabel.charAt(0)) + modelLabel.substring(1);
            }

            String soc;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && Build.SOC_MODEL != null
                    && !Build.SOC_MODEL.equalsIgnoreCase("unknown")) {
                soc = Build.SOC_MODEL;
            } else {
                soc = Build.HARDWARE + " · " + Build.BOARD;
            }
            String abi = Build.SUPPORTED_ABIS.length > 0 ? Build.SUPPORTED_ABIS[0] : Build.CPU_ABI;
            String cores = Runtime.getRuntime().availableProcessors() + " núcleos";

            ActivityManager manager = (ActivityManager) context.getSystemService(Context.ACTIVITY_SERVICE);
            ActivityManager.MemoryInfo memoryInfo = new ActivityManager.MemoryInfo();
            if (manager != null) manager.getMemoryInfo(memoryInfo);

            StatFs statFs = new StatFs(Environment.getDataDirectory().getPath());
            long totalStorage = statFs.getBlockCountLong() * statFs.getBlockSizeLong();
            long freeStorage = statFs.getAvailableBlocksLong() * statFs.getBlockSizeLong();

            DisplayMetrics metrics = new DisplayMetrics();
            WindowManager windowManager = (WindowManager) context.getSystemService(Context.WINDOW_SERVICE);
            if (windowManager != null) {
                //noinspection deprecation
                windowManager.getDefaultDisplay().getRealMetrics(metrics);
            }

            JSONObject battery = battery(context);
            int batteryPercentage = battery.optInt("percentage", -1);
            boolean charging = battery.optBoolean("charging", false);

            mobile.put("manufacturerAndModel", modelLabel);
            mobile.put("androidVersion", osLabel());
            mobile.put("chipsetAndArch", soc + " · " + abi + " · " + cores);
            mobile.put("memoryRam", formatBytes(memoryInfo.totalMem));
            mobile.put("internalStorage", formatBytes(totalStorage) + " (" + formatBytes(freeStorage) + " livres)");
            mobile.put("displayResolution", metrics.widthPixels + "x" + metrics.heightPixels
                    + " @ " + String.format(Locale.US, "%.2f", metrics.density) + "x");
            mobile.put("batteryCapacityAndHealth", (batteryPercentage >= 0 ? batteryPercentage + "%" : "—")
                    + (charging ? " · carregando" : ""));

            JSONObject specs = new JSONObject();
            specs.put("deviceId", deviceId);
            specs.put("deviceName", deviceName);
            specs.put("deviceType", "mobile");
            specs.put("source", "local");
            specs.put("collectedAt", new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US)
                    .format(new Date()));
            specs.put("mobile", mobile);
            return specs;
        } catch (Exception error) {
            try {
                JSONObject specs = new JSONObject();
                specs.put("deviceId", deviceId);
                specs.put("deviceName", deviceName);
                specs.put("deviceType", "mobile");
                specs.put("source", "local");
                specs.put("collectedAt", JSONObject.NULL);
                specs.put("mobile", mobile);
                return specs;
            } catch (JSONException ignored) {
                return new JSONObject();
            }
        }
    }
}
