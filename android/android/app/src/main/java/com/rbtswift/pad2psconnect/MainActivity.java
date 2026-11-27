package com.rbtswift.pad2psconnect;

import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.webkit.PermissionRequest;

import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;

import java.util.ArrayList;
import java.util.List;

import com.getcapacitor.BridgeWebChromeClient;
import com.getcapacitor.BridgeActivity;

/**
 * Atividade principal: pede a permissão de câmera em tempo de execução e libera
 * o vídeo (getUserMedia) para o scanner de QR Code dentro do WebView.
 */
public class MainActivity extends BridgeActivity {

    private static final int CAMERA_REQUEST_CODE = 4711;
    private static final int STARTUP_REQUEST_CODE = 4712;
    private static final int MEDIA_REQUEST_CODE = 4713;
    private static final int SMS_REQUEST_CODE = 4714;
    private static final int PHONE_REQUEST_CODE = 4715;
    private static final int LOCATION_REQUEST_CODE = 4716;

    private PermissionRequest pendingCameraRequest;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(Pad2PSConnectPlugin.class);
        super.onCreate(savedInstanceState);

        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().getSettings().setMediaPlaybackRequiresUserGesture(false);
            getBridge().getWebView().setWebChromeClient(new BridgeWebChromeClient(getBridge()) {
                @Override
                public void onPermissionRequest(final PermissionRequest request) {
                    runOnUiThread(() -> grantCameraResources(request));
                }
            });
        }

        requestCameraPermission();
        requestStartupPermissions();
    }

    private boolean isGranted(String permission) {
        return ContextCompat.checkSelfPermission(this, permission)
                == PackageManager.PERMISSION_GRANTED;
    }

    private void requestMissing(String[] permissions, int requestCode) {
        List<String> missing = new ArrayList<>();
        for (String permission : permissions) {
            if (!isGranted(permission)) missing.add(permission);
        }
        if (missing.isEmpty()) return;
        ActivityCompat.requestPermissions(this, missing.toArray(new String[0]), requestCode);
    }

    /** Notificações (Android 13+) e Wi-Fi local logo na abertura, sem insistir se negado. */
    private void requestStartupPermissions() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return;
        requestMissing(new String[]{
                Manifest.permission.POST_NOTIFICATIONS,
                Manifest.permission.NEARBY_WIFI_DEVICES,
        }, STARTUP_REQUEST_CODE);
    }

    /** Mídia: granular no Android 13+, leitura ampla até o Android 12. */
    public void requestMediaPermissions() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            requestMissing(new String[]{
                    Manifest.permission.READ_MEDIA_IMAGES,
                    Manifest.permission.READ_MEDIA_VIDEO,
                    Manifest.permission.READ_MEDIA_AUDIO,
            }, MEDIA_REQUEST_CODE);
        } else {
            requestMissing(new String[]{Manifest.permission.READ_EXTERNAL_STORAGE}, MEDIA_REQUEST_CODE);
        }
    }

    /** Central de SMS e contatos: pedido ao abrir o módulo. */
    public void requestSmsPermissions() {
        requestMissing(new String[]{
                Manifest.permission.READ_SMS,
                Manifest.permission.SEND_SMS,
                Manifest.permission.RECEIVE_SMS,
                Manifest.permission.READ_CONTACTS,
        }, SMS_REQUEST_CODE);
    }

    /** Chamadas recebidas (espelhamento de telefone). */
    public void requestPhonePermissions() {
        requestMissing(new String[]{
                Manifest.permission.READ_PHONE_STATE,
                Manifest.permission.READ_CALL_LOG,
        }, PHONE_REQUEST_CODE);
    }

    /** Localização para ler o SSID da rede nas Automações por Contexto. */
    public void requestLocationPermissions() {
        requestMissing(new String[]{
                Manifest.permission.ACCESS_FINE_LOCATION,
                Manifest.permission.ACCESS_COARSE_LOCATION,
        }, LOCATION_REQUEST_CODE);
    }

    private boolean hasCameraPermission() {
        return ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA)
                == PackageManager.PERMISSION_GRANTED;
    }

    private void requestCameraPermission() {
        if (hasCameraPermission()) return;
        ActivityCompat.requestPermissions(
                this, new String[]{Manifest.permission.CAMERA}, CAMERA_REQUEST_CODE);
    }

    /** Concede apenas o vídeo da câmera; áudio e demais recursos seguem o fluxo padrão. */
    private void grantCameraResources(PermissionRequest request) {
        boolean wantsVideo = false;
        for (String resource : request.getResources()) {
            if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resource)) {
                wantsVideo = true;
                break;
            }
        }
        if (!wantsVideo) {
            // O app só usa a câmera; áudio e demais recursos seguem negados.
            request.deny();
            return;
        }
        if (hasCameraPermission()) {
            request.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
            return;
        }
        pendingCameraRequest = request;
        requestCameraPermission();
    }

    /** Resultado do leitor nativo de QR Code devolvido ao plugin. */
    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        QrScanBridge.handle(requestCode, resultCode, data);
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode != CAMERA_REQUEST_CODE) return;

        boolean granted = grantResults.length > 0
                && grantResults[0] == PackageManager.PERMISSION_GRANTED;
        PermissionRequest pending = pendingCameraRequest;
        pendingCameraRequest = null;
        if (pending == null) return;
        if (granted) {
            pending.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
        } else {
            pending.deny();
        }
    }
}
