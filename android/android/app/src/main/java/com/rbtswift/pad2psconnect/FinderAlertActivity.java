package com.rbtswift.pad2psconnect;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import androidx.appcompat.app.AppCompatActivity;
import androidx.core.app.NotificationCompat;

/**
 * Alerta de tela cheia do Localizador: mostra a mensagem personalizada mesmo com o
 * aparelho bloqueado, toca o alarme e permite encerrar o alerta pelo próprio celular.
 */
public class FinderAlertActivity extends AppCompatActivity {

    static final String EXTRA_MESSAGE = "message";
    static final String EXTRA_DURATION = "durationMs";
    private static final String CHANNEL = "pad2ps_finder";
    private static final int NOTIFICATION_ID = 1719;

    private AlarmPlayer alarm;
    private long durationMs = 30000;

    /** Publica a notificação de tela cheia e tenta abrir a atividade imediatamente. */
    static void show(Context context, String message, long durationMs) {
        String text = message == null || message.trim().isEmpty()
                ? "Encontre este dispositivo pelo Pad2PS Connect"
                : message.trim();
        long duration = Math.max(3000, Math.min(300000, durationMs <= 0 ? 30000 : durationMs));
        try {
            NotificationManager manager =
                    (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (manager == null) return;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                NotificationChannel channel = new NotificationChannel(CHANNEL,
                        "Alerta de localização", NotificationManager.IMPORTANCE_HIGH);
                channel.setDescription("Alerta de tela cheia disparado pelo Pad2PS Connect");
                channel.enableVibration(true);
                manager.createNotificationChannel(channel);
            }
            int flags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) flags |= PendingIntent.FLAG_IMMUTABLE;
            Intent intent = new Intent(context, FinderAlertActivity.class)
                    .putExtra(EXTRA_MESSAGE, text)
                    .putExtra(EXTRA_DURATION, duration)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            PendingIntent pending = PendingIntent.getActivity(context, NOTIFICATION_ID, intent, flags);

            NotificationCompat.Builder builder = new NotificationCompat.Builder(context, CHANNEL)
                    .setSmallIcon(context.getApplicationInfo().icon)
                    .setContentTitle("PAD2PS · Localizar dispositivo")
                    .setContentText(text)
                    .setStyle(new NotificationCompat.BigTextStyle().bigText(text))
                    .setPriority(NotificationCompat.PRIORITY_MAX)
                    .setCategory(NotificationCompat.CATEGORY_ALARM)
                    .setAutoCancel(true)
                    .setOngoing(true)
                    .setVibrate(new long[]{0, 500, 250, 500})
                    .setFullScreenIntent(pending, true)
                    .setContentIntent(pending);
            manager.notify(NOTIFICATION_ID, builder.build());
        } catch (Exception ignored) {
            // Notificação bloqueada: a atividade ainda é iniciada abaixo.
        }
        try {
            context.startActivity(new Intent(context, FinderAlertActivity.class)
                    .putExtra(EXTRA_MESSAGE, text)
                    .putExtra(EXTRA_DURATION, duration)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP));
        } catch (Exception ignored) {
            // Android 10+ pode exigir interação do usuário: a notificação de tela cheia cobre.
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        } else {
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED
                    | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
        }
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        Intent source = getIntent();
        String message = source == null ? "" : source.getStringExtra(EXTRA_MESSAGE);
        durationMs = source == null ? 30000 : source.getLongExtra(EXTRA_DURATION, 30000);
        if (message == null || message.trim().isEmpty()) {
            message = "Encontre este dispositivo pelo Pad2PS Connect";
        }
        buildUi(message);
        try {
            alarm = new AlarmPlayer(this);
            alarm.play(durationMs);
        } catch (Exception ignored) {
        }
    }

    private void buildUi(String message) {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        root.setPadding(48, 64, 48, 64);
        root.setBackgroundColor(Color.parseColor("#09090B"));

        TextView badge = new TextView(this);
        badge.setText("PAD2PS CONNECT");
        badge.setTextColor(Color.parseColor("#FF3D9A"));
        badge.setTextSize(14);
        badge.setTypeface(Typeface.DEFAULT_BOLD);
        badge.setGravity(Gravity.CENTER);
        badge.setLetterSpacing(0.18f);
        root.addView(badge);

        TextView title = new TextView(this);
        title.setText("DISPOSITIVO LOCALIZADO");
        title.setTextColor(Color.WHITE);
        title.setTextSize(24);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        title.setGravity(Gravity.CENTER);
        title.setPadding(0, 24, 0, 16);
        root.addView(title);

        TextView body = new TextView(this);
        body.setText(message);
        body.setTextColor(Color.parseColor("#E4E4E7"));
        body.setTextSize(17);
        body.setGravity(Gravity.CENTER);
        root.addView(body);

        Button stop = new Button(this);
        stop.setText("PARAR ALERTA");
        stop.setAllCaps(true);
        stop.setTextColor(Color.WHITE);
        stop.setBackgroundColor(Color.parseColor("#FF3D9A"));
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, 132);
        params.topMargin = 64;
        stop.setLayoutParams(params);
        stop.setOnClickListener((View view) -> finish());
        root.addView(stop);

        setContentView(root);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
    }

    @Override
    protected void onDestroy() {
        if (alarm != null) {
            try {
                alarm.stop();
            } catch (Exception ignored) {
            }
        }
        try {
            NotificationManager manager =
                    (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (manager != null) manager.cancel(NOTIFICATION_ID);
        } catch (Exception ignored) {
        }
        super.onDestroy();
    }
}
