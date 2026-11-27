package com.rbtswift.pad2psconnect;

import android.content.Context;
import android.hardware.camera2.CameraCharacteristics;
import android.hardware.camera2.CameraManager;
import android.os.Build;

import org.json.JSONObject;

/**
 * Lanterna remota (módulo Localizador): liga/desliga o flash pelo CameraManager e,
 * quando pedido, pisca por um período limitado. Não abre a câmera nem grava nada.
 */
final class TorchController {

    private static CameraManager manager;
    private static String cameraId;
    private static volatile boolean torchOn;
    private static volatile boolean blinking;
    private static Thread blinkThread;

    private TorchController() {
    }

    static String resolveCamera(Context context) throws Exception {
        if (manager == null) {
            manager = (CameraManager) context.getApplicationContext()
                    .getSystemService(Context.CAMERA_SERVICE);
        }
        if (manager == null) return null;
        if (cameraId != null) return cameraId;
        String fallback = null;
        for (String id : manager.getCameraIdList()) {
            CameraCharacteristics characteristics = manager.getCameraCharacteristics(id);
            Boolean flash = characteristics.get(CameraCharacteristics.FLASH_INFO_AVAILABLE);
            if (flash == null || !flash) continue;
            Integer facing = characteristics.get(CameraCharacteristics.LENS_FACING);
            if (facing != null && facing == CameraCharacteristics.LENS_FACING_BACK) {
                cameraId = id;
                return cameraId;
            }
            if (fallback == null) fallback = id;
        }
        cameraId = fallback;
        return cameraId;
    }

    /** Liga/desliga (ou pisca) o flash. Sempre devolve um JSON serializável. */
    static synchronized JSONObject setTorch(Context context, boolean on, boolean blink, long durationMs) {
        JSONObject result = new JSONObject();
        try {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) {
                result.put("ok", false);
                result.put("error", "torch_requires_android_6");
                return result;
            }
            String id = resolveCamera(context);
            if (id == null) {
                result.put("ok", false);
                result.put("error", "torch_unavailable");
                return result;
            }
            stopBlink();
            if (blink) {
                startBlink(id, durationMs);
                result.put("ok", true);
                result.put("blinking", true);
                result.put("torch", true);
                result.put("backend", "camera2");
                return result;
            }
            manager.setTorchMode(id, on);
            torchOn = on;
            result.put("ok", true);
            result.put("torch", on);
            result.put("backend", "camera2");
        } catch (Exception error) {
            try {
                result.put("ok", false);
                result.put("error", error.getMessage() == null ? "torch_failed" : error.getMessage());
            } catch (Exception ignored) {
            }
        }
        return result;
    }

    private static void startBlink(String id, long durationMs) {
        blinking = true;
        final long duration = Math.max(1000, Math.min(120000, durationMs <= 0 ? 15000 : durationMs));
        final long deadline = System.currentTimeMillis() + duration;
        blinkThread = new Thread(() -> {
            boolean state = false;
            try {
                while (blinking && System.currentTimeMillis() < deadline) {
                    state = !state;
                    if (manager != null) manager.setTorchMode(id, state);
                    Thread.sleep(420);
                }
            } catch (Exception ignored) {
            } finally {
                blinking = false;
                torchOn = false;
                try {
                    if (manager != null) manager.setTorchMode(id, false);
                } catch (Exception ignored) {
                }
            }
        }, "pad2ps-torch-blink");
        blinkThread.setDaemon(true);
        blinkThread.start();
    }

    static synchronized void stopBlink() {
        blinking = false;
        Thread thread = blinkThread;
        blinkThread = null;
        if (thread != null) thread.interrupt();
    }

    static synchronized void release(Context context) {
        stopBlink();
        try {
            if (manager != null && cameraId != null) manager.setTorchMode(cameraId, false);
        } catch (Exception ignored) {
        }
        torchOn = false;
    }
}
