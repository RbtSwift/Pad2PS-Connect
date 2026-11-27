package com.rbtswift.pad2psconnect;

import android.app.Activity;
import android.content.Intent;

import com.getcapacitor.JSObject;
import com.getcapacitor.PluginCall;

/** Liga a Activity nativa de leitura de QR Code de volta ao plugin Capacitor. */
final class QrScanBridge {

    static final int REQUEST_CODE = 4720;

    private static PluginCall pending;

    private QrScanBridge() {
    }

    static synchronized void register(PluginCall call) {
        pending = call;
    }

    static synchronized void cancelPending(String message) {
        PluginCall call = pending;
        pending = null;
        if (call != null) call.reject(message);
    }

    static synchronized void handle(int requestCode, int resultCode, Intent data) {
        if (requestCode != REQUEST_CODE) return;
        PluginCall call = pending;
        pending = null;
        if (call == null) return;

        if (resultCode == Activity.RESULT_OK && data != null) {
            String text = data.getStringExtra(QrScannerActivity.EXTRA_RESULT);
            if (text == null || text.isEmpty()) {
                call.reject("Nenhum QR Code reconhecido");
                return;
            }
            JSObject result = new JSObject();
            result.put("text", text);
            call.resolve(result);
            return;
        }
        call.reject("Leitura de QR Code cancelada");
    }
}
