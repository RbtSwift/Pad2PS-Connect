package com.rbtswift.pad2psconnect;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * Ações Aceitar/Recusar da notificação de solicitação de pareamento.
 * Aceitar conclui o pareamento e abre o app em primeiro plano.
 */
public class PairingActionReceiver extends BroadcastReceiver {

    static final String ACTION_ACCEPT = "com.rbtswift.pad2psconnect.PAIR_ACCEPT";
    static final String ACTION_REJECT = "com.rbtswift.pad2psconnect.PAIR_REJECT";
    static final String EXTRA_DEVICE_ID = "deviceId";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null || intent.getAction() == null) return;
        String deviceId = intent.getStringExtra(EXTRA_DEVICE_ID);
        LanEngine.handlePairingNotification(intent.getAction(), deviceId);

        if (ACTION_ACCEPT.equals(intent.getAction())) {
            try {
                Intent open = new Intent(context, MainActivity.class);
                open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
                context.startActivity(open);
            } catch (Exception ignored) {
            }
        }
    }
}
