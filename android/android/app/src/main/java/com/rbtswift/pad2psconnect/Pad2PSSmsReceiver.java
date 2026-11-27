package com.rbtswift.pad2psconnect;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.provider.Telephony;
import android.telephony.SmsMessage;

import org.json.JSONObject;

/** Recebe SMS novos e repassa o texto ao dispositivo pareado (Central de SMS). */
public class Pad2PSSmsReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null || !Telephony.Sms.Intents.SMS_RECEIVED_ACTION.equals(intent.getAction())) return;
        SmsMessage[] messages = Telephony.Sms.Intents.getMessagesFromIntent(intent);
        if (messages == null || messages.length == 0) return;

        StringBuilder body = new StringBuilder();
        String sender = "";
        for (SmsMessage message : messages) {
            if (message == null) continue;
            if (sender.isEmpty()) sender = message.getOriginatingAddress();
            body.append(message.getMessageBody() == null ? "" : message.getMessageBody());
        }
        if (body.length() == 0) return;

        JSONObject payload = new JSONObject();
        try {
            payload.put("t", "sms");
            payload.put("text", sender + ": " + body);
            payload.put("sender", sender);
            payload.put("message", body.toString());
        } catch (Exception ignored) {
        }
        LanEngine.forwardSystemEvent(payload);
    }
}
