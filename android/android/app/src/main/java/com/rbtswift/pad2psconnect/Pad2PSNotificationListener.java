package com.rbtswift.pad2psconnect;

import android.app.Notification;
import android.content.Context;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;

import org.json.JSONObject;

/**
 * Captura as notificações do aparelho e repassa ao Pad2PS Connect, que envia
 * o espelho para o PC/celular pareado (módulo de Notificações).
 */
public class Pad2PSNotificationListener extends NotificationListenerService {

    private static Pad2PSNotificationListener instance;

    static boolean isConnected() {
        return instance != null;
    }

    @Override
    public void onListenerConnected() {
        instance = this;
    }

    @Override
    public void onListenerDisconnected() {
        if (instance == this) instance = null;
    }

    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        if (sbn == null || sbn.getNotification() == null) return;
        // Ignora as próprias notificações e as persistentes do sistema.
        if (getPackageName().equals(sbn.getPackageName())) return;
        if ((sbn.getNotification().flags & Notification.FLAG_ONGOING_EVENT) != 0) return;

        Bundle extras = sbn.getNotification().extras;
        if (extras == null) return;
        CharSequence title = extras.getCharSequence(Notification.EXTRA_TITLE);
        CharSequence text = extras.getCharSequence(Notification.EXTRA_TEXT);
        if (text == null) text = extras.getCharSequence(Notification.EXTRA_BIG_TEXT);

        JSONObject payload = new JSONObject();
        try {
            payload.put("t", "notification");
            payload.put("app", appLabel(sbn.getPackageName()));
            payload.put("sender", title == null ? "" : title.toString());
            payload.put("message", text == null ? "" : text.toString());
            payload.put("time", sbn.getPostTime());
        } catch (Exception ignored) {
        }
        LanEngine.forwardSystemEvent(payload);
    }

    private String appLabel(String packageName) {
        try {
            Context context = getApplicationContext();
            return context.getPackageManager()
                    .getApplicationLabel(context.getPackageManager().getApplicationInfo(packageName, 0))
                    .toString();
        } catch (Exception error) {
            return packageName;
        }
    }
}
