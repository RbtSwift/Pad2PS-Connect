package com.rbtswift.pad2psconnect;

import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.os.Bundle;
import android.util.Size;
import android.view.Gravity;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.widget.TextView;
import android.widget.Toast;

import androidx.appcompat.app.AppCompatActivity;
import androidx.camera.core.CameraSelector;
import androidx.camera.core.ImageAnalysis;
import androidx.camera.core.ImageProxy;
import androidx.camera.core.Preview;
import androidx.camera.lifecycle.ProcessCameraProvider;
import androidx.camera.view.PreviewView;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;

import com.google.common.util.concurrent.ListenableFuture;
import com.google.zxing.BarcodeFormat;
import com.google.zxing.BinaryBitmap;
import com.google.zxing.DecodeHintType;
import com.google.zxing.LuminanceSource;
import com.google.zxing.MultiFormatReader;
import com.google.zxing.PlanarYUVLuminanceSource;
import com.google.zxing.Result;
import com.google.zxing.common.HybridBinarizer;

import java.nio.ByteBuffer;
import java.util.Collections;
import java.util.EnumMap;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Leitor nativo de QR Code (CameraX + ZXing). Solicita CAMERA em tempo de
 * execução e devolve o conteúdo lido para o plugin Capacitor.
 */
public class QrScannerActivity extends AppCompatActivity {

    static final String EXTRA_RESULT = "qr";
    private static final int CAMERA_REQUEST = 4721;

    private PreviewView previewView;
    private ExecutorService executor;
    private final MultiFormatReader reader = new MultiFormatReader();

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        buildLayout();

        if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA)
                != PackageManager.PERMISSION_GRANTED) {
            ActivityCompat.requestPermissions(
                    this, new String[]{Manifest.permission.CAMERA}, CAMERA_REQUEST);
            return;
        }
        startCamera();
    }

    private void buildLayout() {
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.BLACK);

        previewView = new PreviewView(this);
        previewView.setScaleType(PreviewView.ScaleType.FILL_CENTER);
        root.addView(previewView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        TextView hint = new TextView(this);
        hint.setText("Aponte para o QR Code de pareamento do Pad2PS Connect");
        hint.setTextColor(Color.WHITE);
        hint.setTextSize(14f);
        hint.setGravity(Gravity.CENTER);
        hint.setPadding(32, 48, 32, 48);
        FrameLayout.LayoutParams hintParams = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        hintParams.gravity = Gravity.BOTTOM;
        root.addView(hint, hintParams);

        TextView cancel = new TextView(this);
        cancel.setText("Cancelar");
        cancel.setTextColor(Color.WHITE);
        cancel.setTextSize(15f);
        cancel.setGravity(Gravity.CENTER);
        cancel.setPadding(20, 20, 20, 20);
        cancel.setOnClickListener(v -> cancelScan());
        FrameLayout.LayoutParams cancelParams = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        cancelParams.gravity = Gravity.TOP | Gravity.END;
        root.addView(cancel, cancelParams);

        setContentView(root);
    }

    private void startCamera() {
        executor = Executors.newSingleThreadExecutor();
        Map<DecodeHintType, Object> hints = new EnumMap<>(DecodeHintType.class);
        hints.put(DecodeHintType.POSSIBLE_FORMATS, Collections.singletonList(BarcodeFormat.QR_CODE));
        hints.put(DecodeHintType.TRY_HARDER, Boolean.TRUE);
        reader.setHints(hints);
        ListenableFuture<ProcessCameraProvider> future = ProcessCameraProvider.getInstance(this);
        future.addListener(
                () -> {
                    try {
                        ProcessCameraProvider provider = future.get();
                        Preview preview = new Preview.Builder().build();
                        preview.setSurfaceProvider(previewView.getSurfaceProvider());

                        ImageAnalysis analysis = new ImageAnalysis.Builder()
                                .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
                                .setTargetResolution(new Size(1280, 720))
                                .build();
                        analysis.setAnalyzer(executor, this::analyze);

                        provider.unbindAll();
                        provider.bindToLifecycle(
                                this, CameraSelector.DEFAULT_BACK_CAMERA, preview, analysis);
                    } catch (Exception error) {
                        Toast.makeText(
                                        this,
                                        "Câmera indisponível: " + error.getMessage(),
                                        Toast.LENGTH_LONG)
                                .show();
                        setResult(RESULT_CANCELED);
                        finish();
                    }
                },
                ContextCompat.getMainExecutor(this));
    }

    private void analyze(ImageProxy image) {
        try {
            ImageProxy.PlaneProxy plane = image.getPlanes()[0];
            ByteBuffer buffer = plane.getBuffer();
            int width = image.getWidth();
            int height = image.getHeight();
            int rowStride = Math.max(plane.getRowStride(), width);
            byte[] data = new byte[buffer.remaining()];
            buffer.get(data);

            PlanarYUVLuminanceSource source =
                    new PlanarYUVLuminanceSource(data, rowStride, height, 0, 0, width, height, false);
            int rotation = image.getImageInfo().getRotationDegrees();
            LuminanceSource frameSource = source;
            if (rotation == 90) {
                frameSource = source.rotateCounterClockwise();
            } else if (rotation == 270) {
                frameSource = source.rotateCounterClockwise()
                        .rotateCounterClockwise()
                        .rotateCounterClockwise();
            } else if (rotation == 180) {
                frameSource = source.rotateCounterClockwise()
                        .rotateCounterClockwise();
            }

            BinaryBitmap bitmap = new BinaryBitmap(new HybridBinarizer(frameSource));
            Result result = reader.decodeWithState(bitmap);
            if (result != null && result.getText() != null) {
                String text = result.getText();
                runOnUiThread(() -> finishWithResult(text));
            }
        } catch (Exception ignored) {
            // Quadro sem QR Code legível: segue para o próximo.
        } finally {
            image.close();
        }
    }

    private void finishWithResult(String text) {
        Intent data = new Intent();
        data.putExtra(EXTRA_RESULT, text);
        setResult(RESULT_OK, data);
        finish();
    }

    private void cancelScan() {
        setResult(RESULT_CANCELED);
        finish();
    }

    @Override
    public void onRequestPermissionsResult(
            int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode != CAMERA_REQUEST) return;
        boolean granted = grantResults.length > 0
                && grantResults[0] == PackageManager.PERMISSION_GRANTED;
        if (granted) {
            startCamera();
        } else {
            Toast.makeText(this, "Permissão de câmera necessária", Toast.LENGTH_SHORT).show();
            cancelScan();
        }
    }

    @Override
    protected void onDestroy() {
        super.onDestroy();
        if (executor != null) executor.shutdownNow();
    }
}
