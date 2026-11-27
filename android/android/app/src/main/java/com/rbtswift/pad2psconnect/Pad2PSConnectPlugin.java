package com.rbtswift.pad2psconnect;

import android.content.Intent;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Iterator;

/**
 * Ponte Capacitor entre a interface React e a camada de rede local nativa.
 * Os nomes dos métodos espelham a API do preload do Electron.
 */
@CapacitorPlugin(name = "Pad2PSConnect")
public class Pad2PSConnectPlugin extends Plugin {

    private interface Task {
        void run(PluginCall call) throws Exception;
    }

    private LanEngine engine;

    @Override
    public void load() {
        engine = new LanEngine(getContext(), event -> {
            JSObject payload = toJSObject(event);
            getBridge().executeOnMainThread(() -> notifyListeners("pad2psEvent", payload));
        });
    }

    private static JSObject toJSObject(JSONObject source) {
        JSObject target = new JSObject();
        if (source == null) return target;
        Iterator<String> keys = source.keys();
        while (keys.hasNext()) {
            String key = keys.next();
            try {
                Object value = source.opt(key);
                if (value == null) value = JSONObject.NULL;
                target.put(key, value);
            } catch (Exception ignored) {
            }
        }
        return target;
    }

    private JSObject wrap(String key, JSONArray array) {
        JSObject object = new JSObject();
        try {
            object.put(key, array);
        } catch (Exception ignored) {
        }
        return object;
    }

    private void runAsync(PluginCall call, Task task) {
        new Thread(() -> {
            try {
                task.run(call);
            } catch (Exception error) {
                call.reject(error.getMessage() == null ? "Falha na rede local" : error.getMessage());
            }
        }, "pad2ps-plugin").start();
    }

    @PluginMethod
    public void start(PluginCall call) {
        runAsync(call, c -> c.resolve(toJSObject(engine.start(c.getString("deviceName")))));
    }

    @PluginMethod
    public void stop(PluginCall call) {
        runAsync(call, c -> {
            engine.stop();
            c.resolve();
        });
    }

    @PluginMethod
    public void scan(PluginCall call) {
        runAsync(call, c -> {
            Integer timeout = c.getInt("timeoutMs", 3000);
            JSONArray devices = engine.scan(timeout == null ? 3000 : timeout);
            c.resolve(wrap("devices", devices));
        });
    }

    @PluginMethod
    public void getState(PluginCall call) {
        runAsync(call, c -> {
            JSObject state = toJSObject(engine.info());
            state.put("devices", engine.devicesArray());
            c.resolve(state);
        });
    }

    @PluginMethod
    public void pair(PluginCall call) {
        runAsync(call, c -> {
            String deviceId = c.getString("deviceId");
            String ip = c.getString("ip");
            Integer port = c.getInt("port", 0);
            String name = c.getString("deviceName");
            String token = c.getString("pairToken", "");
            c.resolve(toJSObject(engine.pair(deviceId, ip, port == null ? 0 : port, name,
                    token == null ? "" : token, 15_000)));
        });
    }

    @PluginMethod
    public void localEndpoint(PluginCall call) {
        runAsync(call, c -> c.resolve(toJSObject(engine.localEndpoint())));
    }

    /** Leitor nativo de QR Code (CameraX + ZXing) com CAMERA em tempo de execução. */
    @PluginMethod
    public void scanQrCode(PluginCall call) {
        if (getActivity() == null) {
            call.reject("Atividade indisponível para abrir a câmera");
            return;
        }
        QrScanBridge.register(call);
        Intent intent = new Intent(getContext(), QrScannerActivity.class);
        getActivity().startActivityForResult(intent, QrScanBridge.REQUEST_CODE);
    }

    /** Grava relatórios .txt/.pdf em Downloads/Pad2PS-Connect (MediaStore). */
    @PluginMethod
    public void saveReport(PluginCall call) {
        runAsync(call, c -> c.resolve(toJSObject(engine.saveReport(
                c.getString("name", "relatorio.txt"),
                c.getString("mimeType", "text/plain"),
                c.getString("dataBase64", "")))));
    }

    /* ---------------- permissões e serviços do sistema ---------------- */

    private void runOnActivity(Runnable action) {
        if (getActivity() == null) return;
        getActivity().runOnUiThread(action);
    }

    @PluginMethod
    public void requestMediaPermissions(PluginCall call) {
        runOnActivity(() -> {
            if (getActivity() instanceof MainActivity) {
                ((MainActivity) getActivity()).requestMediaPermissions();
            }
        });
        call.resolve();
    }

    @PluginMethod
    public void requestSmsPermissions(PluginCall call) {
        runOnActivity(() -> {
            if (getActivity() instanceof MainActivity) {
                ((MainActivity) getActivity()).requestSmsPermissions();
            }
        });
        call.resolve();
    }

    @PluginMethod
    public void requestPhonePermissions(PluginCall call) {
        runOnActivity(() -> {
            if (getActivity() instanceof MainActivity) {
                ((MainActivity) getActivity()).requestPhonePermissions();
            }
        });
        call.resolve();
    }

    @PluginMethod
    public void requestLocationPermissions(PluginCall call) {
        runOnActivity(() -> {
            if (getActivity() instanceof MainActivity) {
                ((MainActivity) getActivity()).requestLocationPermissions();
            }
        });
        call.resolve();
    }

    @PluginMethod
    public void notificationAccess(PluginCall call) {
        runAsync(call, c -> {
            JSObject result = new JSObject();
            result.put("granted", engine.hasNotificationAccess());
            c.resolve(result);
        });
    }

    @PluginMethod
    public void openNotificationSettings(PluginCall call) {
        runAsync(call, c -> {
            engine.openNotificationSettings();
            c.resolve();
        });
    }

    @PluginMethod
    public void allFilesAccess(PluginCall call) {
        runAsync(call, c -> {
            JSObject result = new JSObject();
            result.put("granted", engine.hasAllFilesAccess());
            c.resolve(result);
        });
    }

    @PluginMethod
    public void openAllFilesAccessSettings(PluginCall call) {
        runAsync(call, c -> {
            engine.openAllFilesAccessSettings();
            c.resolve();
        });
    }

    @PluginMethod
    public void wifiSsid(PluginCall call) {
        runAsync(call, c -> {
            JSObject result = new JSObject();
            result.put("ssid", engine.currentSsid());
            c.resolve(result);
        });
    }

    @PluginMethod
    public void acceptPairing(PluginCall call) {
        runAsync(call, c -> {
            JSONObject device = engine.acceptPairing(c.getString("deviceId"));
            JSObject result = new JSObject();
            result.put("ok", true);
            result.put("device", toJSObject(device));
            c.resolve(result);
        });
    }

    @PluginMethod
    public void rejectPairing(PluginCall call) {
        runAsync(call, c -> {
            engine.rejectPairing(c.getString("deviceId"));
            c.resolve();
        });
    }

    @PluginMethod
    public void unpair(PluginCall call) {
        runAsync(call, c -> {
            engine.unpair(c.getString("deviceId"));
            c.resolve();
        });
    }

    @PluginMethod
    public void ping(PluginCall call) {
        runAsync(call, c -> {
            JSONObject device = engine.ping(c.getString("deviceId"));
            JSObject result = new JSObject();
            result.put("latencyMs", device.optLong("latencyMs"));
            c.resolve(result);
        });
    }

    @PluginMethod
    public void ring(PluginCall call) {
        runAsync(call, c -> {
            Integer duration = c.getInt("durationMs", 20000);
            engine.ring(c.getString("deviceId"), duration == null ? 20000 : duration);
            c.resolve();
        });
    }

    @PluginMethod
    public void stopRing(PluginCall call) {
        runAsync(call, c -> {
            engine.stopRing();
            c.resolve();
        });
    }

    @PluginMethod
    public void sendFiles(PluginCall call) {
        runAsync(call, c -> {
            JSArray rawFiles = c.getArray("files");
            JSONArray files = rawFiles == null ? new JSONArray() : rawFiles;
            JSONArray transferIds = engine.sendFiles(c.getString("deviceId"), files);
            c.resolve(wrap("transferIds", transferIds));
        });
    }

    @PluginMethod
    public void sendText(PluginCall call) {
        runAsync(call, c -> {
            Double value = c.getDouble("value", 0d);
            engine.sendText(c.getString("deviceId"), c.getString("kind"), c.getString("text"),
                    value == null ? 0d : value);
            c.resolve();
        });
    }

    @PluginMethod
    public void getLocalSpecs(PluginCall call) {
        runAsync(call, c -> c.resolve(toJSObject(engine.localSpecs())));
    }

    @PluginMethod
    public void requestRemoteSpecs(PluginCall call) {
        runAsync(call, c -> c.resolve(toJSObject(engine.requestRemoteSpecs(c.getString("deviceId")))));
    }

    @PluginMethod
    public void startClipboardSync(PluginCall call) {
        runAsync(call, c -> {
            engine.setClipboardSync(c.getBoolean("enabled", false));
            c.resolve();
        });
    }

    @PluginMethod
    public void writeClipboard(PluginCall call) {
        runAsync(call, c -> {
            engine.writeClipboard(c.getString("text", ""));
            c.resolve();
        });
    }

    @PluginMethod
    public void openDownloads(PluginCall call) {
        runAsync(call, c -> {
            engine.openDownloads();
            c.resolve();
        });
    }

    /* ---------------- barramento de módulos ---------------- */

    @PluginMethod
    public void getModules(PluginCall call) {
        runAsync(call, c -> c.resolve(toJSObject(engine.modules())));
    }

    @PluginMethod
    public void setModules(PluginCall call) {
        runAsync(call, c -> {
            JSONObject partial = call.getObject("modules");
            c.resolve(toJSObject(engine.setModules(partial)));
        });
    }

    /* ---------------- módulos opcionais da Fase 2 ---------------- */

    /** Executa uma ação de módulo no PC pareado e devolve o ACK (bloqueante). */
    @PluginMethod
    public void moduleAction(PluginCall call) {
        runAsync(call, c -> {
            Integer timeout = c.getInt("timeoutMs", 15000);
            JSONObject fields = c.getObject("fields");
            c.resolve(toJSObject(engine.moduleAction(
                    c.getString("deviceId"),
                    c.getString("actionType"),
                    fields == null ? new JSONObject() : fields,
                    timeout == null ? 15000 : timeout)));
        });
    }

    /* ---------------- módulos avançados da Fase 3 ---------------- */

    /** Envia sinalização WebRTC (offer/answer/candidate) ao PC. */
    @PluginMethod
    public void sendRtcSignal(PluginCall call) {
        runAsync(call, c -> c.resolve(toJSObject(engine.sendRtcSignal(
                c.getString("type", "rtc:screen"), c.getObject("signal")))));
    }

    /** Reprodução do áudio do PC (UDP) ou status do receptor no celular. */
    @PluginMethod
    public void audioReceiver(PluginCall call) {
        runAsync(call, c -> {
            String action = c.getString("action", "status");
            Integer port = c.getInt("port", 1717);
            Integer buffer = c.getInt("bufferMs", 60);
            if ("start".equals(action)) {
                c.resolve(toJSObject(LanAudioPlayer.start(port, 48000, 2, buffer)));
            } else if ("stop".equals(action)) {
                c.resolve(toJSObject(LanAudioPlayer.stop()));
            } else {
                c.resolve(toJSObject(LanAudioPlayer.status()));
            }
        });
    }

    /** Estado do acesso a arquivos (Scoped Storage / MANAGE_EXTERNAL_STORAGE). */
    @PluginMethod
    public void storageStatus(PluginCall call) {
        runAsync(call, c -> c.resolve(toJSObject(LanFileBrowser.status())));
    }

    /** Magic Packet UDP 9 com o MAC/broadcast capturados no pareamento. */
    @PluginMethod
    public void wakeOnLan(PluginCall call) {
        runAsync(call, c -> c.resolve(toJSObject(engine.wakeOnLan(
                c.getString("mac", ""), c.getString("broadcast", "")))));
    }

    @PluginMethod
    public void powerInfo(PluginCall call) {
        runAsync(call, c -> c.resolve(toJSObject(engine.powerInfo())));
    }
}
