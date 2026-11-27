package com.rbtswift.pad2psconnect;

import android.app.Notification;
import android.app.RemoteInput;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Captura as notificações do aparelho e repassa ao Pad2PS Connect, incluindo as
 * ações rápidas (Responder, Marcar como lida, Dispensar) do módulo de notificações
 * enriquecidas. Também executa as ações pedidas pelo Desktop.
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
            payload.put("notifId", sbn.getKey());
            payload.put("package", sbn.getPackageName());
            JSONObject actions = describeActions(sbn.getNotification());
            payload.put("actions", actions.optJSONArray("actions"));
            payload.put("canReply", actions.optBoolean("canReply"));
        } catch (Exception ignored) {
        }
        LanEngine.forwardSystemEvent(payload);
    }

    /** Título e índice de cada ação, mais o indicador de resposta livre. */
    private static JSONObject describeActions(Notification notification) {
        JSONObject result = new JSONObject();
        JSONArray list = new JSONArray();
        boolean canReply = false;
        try {
            Notification.Action[] actions = notification.actions;
            if (actions != null) {
                for (int index = 0; index < actions.length; index++) {
                    Notification.Action action = actions[index];
                    if (action == null || action.title == null) continue;
                    JSONObject entry = new JSONObject();
                    entry.put("index", index);
                    entry.put("title", action.title.toString());
                    list.put(entry);
                    RemoteInput[] inputs = action.getRemoteInputs();
                    if (inputs != null && inputs.length > 0) canReply = true;
                }
            }
            result.put("actions", list);
            result.put("canReply", canReply);
        } catch (Exception ignored) {
        }
        return result;
    }

    /** Executa (ou dispensa, quando index < 0) uma ação da notificação indicada. */
    static JSONObject performAction(String key, int index, String replyText) {
        JSONObject result = new JSONObject();
        try {
            Pad2PSNotificationListener service = instance;
            if (service == null) {
                result.put("ok", false);
                result.put("error", "notification_access_unavailable");
                return result;
            }
            StatusBarNotification[] active = service.getActiveNotifications();
            StatusBarNotification target = null;
            if (active != null) {
                for (StatusBarNotification item : active) {
                    if (item != null && item.getKey().equals(key)) {
                        target = item;
                        break;
                    }
                }
            }
            if (target == null) {
                result.put("ok", false);
                result.put("error", "notification_not_found");
                return result;
            }
            if (index < 0) {
                service.cancelNotification(key);
                result.put("ok", true);
                result.put("dismissed", true);
                return result;
            }
            Notification.Action[] actions = target.getNotification().actions;
            if (actions == null || index >= actions.length || actions[index] == null
                    || actions[index].actionIntent == null) {
                result.put("ok", false);
                result.put("error", "action_unavailable");
                return result;
            }
            Intent fillIn = new Intent();
            RemoteInput[] inputs = actions[index].getRemoteInputs();
            if (inputs != null && replyText != null && !replyText.isEmpty()) {
                for (RemoteInput input : inputs) {
                    if (input == null) continue;
                    Bundle bundle = new Bundle();
                    bundle.putCharSequence(input.getResultKey(), replyText);
                    RemoteInput.addResultsToIntent(new RemoteInput[]{input}, fillIn, bundle);
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                        RemoteInput.setResultsSource(fillIn, RemoteInput.SOURCE_FREE_FORM_INPUT);
                    }
                    break;
                }
            }
            actions[index].actionIntent.send(service, 0, fillIn);
            result.put("ok", true);
            result.put("actionIndex", index);
            result.put("replied", replyText != null && !replyText.isEmpty());
        } catch (Exception error) {
            try {
                result.put("ok", false);
                result.put("error", error.getMessage() == null ? "action_failed" : error.getMessage());
            } catch (Exception ignored) {
            }
        }
        return result;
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
