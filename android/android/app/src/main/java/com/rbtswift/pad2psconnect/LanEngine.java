package com.rbtswift.pad2psconnect;

import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.net.wifi.WifiInfo;
import android.net.wifi.WifiManager;
import android.media.AudioManager;
import android.telephony.SmsManager;
import android.view.KeyEvent;
import android.provider.Settings;
import android.telephony.PhoneStateListener;
import android.telephony.TelephonyManager;
import android.os.Build;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.provider.MediaStore;

import androidx.core.app.NotificationCompat;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.InterfaceAddress;
import java.net.NetworkInterface;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Date;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;

/**
 * Camada de rede local do Pad2PS Connect no Android.
 * Descoberta UDP 1716, servidor TCP dinâmico, pareamento por PIN com ECDH,
 * transferência de arquivos para a pasta Downloads, clipboard, alarme e specs reais.
 */
public class LanEngine implements LanSession.Host {

    public interface Listener {
        void onEvent(JSONObject event);
    }

    private static final String PREFS = "pad2ps_connect_identity";
    private static final String APP_TAG = "Pad2PS-Connect";
    private static final int PROTOCOL_VERSION = 1;
    private static final int DISCOVERY_PORT = 1716;
    private static final int DEFAULT_TCP_PORT = 1716;
    private static final long DEVICE_TTL_MS = 12_000L;
    private static final String PAIRING_CHANNEL = "pad2ps_pairing";
    private static final int PAIRING_NOTIFICATION_ID = 1716;

    private static volatile LanEngine instance;

    private final Context context;
    private final Listener listener;
    private final SharedPreferences prefs;
    private final AlarmPlayer alarm;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final Map<String, JSONObject> roster = new ConcurrentHashMap<>();
    private final Map<String, LanSession> sessions = new ConcurrentHashMap<>();
    private final Map<String, LanSession> pendingPairs = new ConcurrentHashMap<>();
    private final List<LanSession> inbound = Collections.synchronizedList(new ArrayList<>());

    private DatagramSocket udpSocket;
    private MulticastLock multicastLock;
    private ServerSocket serverSocket;
    private ScheduledExecutorService scheduler;
    private volatile boolean running;
    private int tcpPort;
    private String deviceId;
    private String deviceSecret;
    private String deviceName;
    /** Token secreto do QR Code da sessão (pareamento automático). */
    private String pairToken = "";
    private boolean clipboardSync;
    private String lastClipboard = "";
    private ClipboardManager clipboardManager;
    private ClipboardManager.OnPrimaryClipChangedListener clipboardListener;

    private PhoneStateListener phoneListener;
    private String lastCallState = "";

    private volatile CountDownLatch specsLatch;
    private volatile JSONObject specsResult;

    private final class MulticastLock {
        private final WifiManager.MulticastLock lock;

        MulticastLock(WifiManager.MulticastLock lock) {
            this.lock = lock;
        }

        void release() {
            try {
                if (lock != null && lock.isHeld()) lock.release();
            } catch (Exception ignored) {
            }
        }
    }

    public LanEngine(Context context, Listener listener) {
        this.context = context.getApplicationContext();
        this.listener = listener;
        instance = this;
        this.prefs = this.context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        this.alarm = new AlarmPlayer(this.context);
        loadIdentity();
    }

    private void loadIdentity() {
        deviceId = prefs.getString("id", null);
        deviceSecret = prefs.getString("secret", null);
        deviceName = prefs.getString("name", null);
        if (deviceId == null || deviceSecret == null) {
            deviceId = "mob-" + LanCrypto.randomHex(8);
            deviceSecret = LanCrypto.randomHex(32);
            prefs.edit().putString("id", deviceId).putString("secret", deviceSecret).apply();
        }
        if (deviceName == null || deviceName.trim().isEmpty()) {
            String model = Build.MODEL == null ? "Android" : Build.MODEL;
            deviceName = model.trim();
        }
    }

    /* ---------------- start/stop ---------------- */

    public synchronized JSONObject start(String requestedName) throws Exception {
        if (requestedName != null && !requestedName.trim().isEmpty()) {
            deviceName = requestedName.trim();
            prefs.edit().putString("name", deviceName).apply();
        }
        if (running) {
            announce();
            return info();
        }

        // Nenhum PIN é gerado aqui: o código de 6 dígitos nasce do handshake TCP.
        pairToken = LanCrypto.randomHex(16);

        serverSocket = new ServerSocket();
        serverSocket.setReuseAddress(true);
        try {
            serverSocket.bind(new InetSocketAddress(DEFAULT_TCP_PORT));
        } catch (IOException busy) {
            serverSocket = new ServerSocket(0);
        }
        tcpPort = serverSocket.getLocalPort();

        udpSocket = new DatagramSocket(null);
        udpSocket.setReuseAddress(true);
        udpSocket.setBroadcast(true);
        udpSocket.bind(new InetSocketAddress(DISCOVERY_PORT));

        acquireMulticastLock();
        running = true;

        Thread acceptThread = new Thread(this::acceptLoop, "pad2ps-accept");
        acceptThread.setDaemon(true);
        acceptThread.start();

        Thread udpThread = new Thread(this::udpLoop, "pad2ps-udp");
        udpThread.setDaemon(true);
        udpThread.start();

        scheduler = Executors.newScheduledThreadPool(2);
        scheduler.scheduleAtFixedRate(this::announce, 0, 4, TimeUnit.SECONDS);
        scheduler.scheduleAtFixedRate(this::sweep, 1, 1, TimeUnit.SECONDS);

        registerClipboardListener();
        registerPhoneListener();
        emit(LanSession.event("log", "message",
                "Serviço local iniciado — UDP " + DISCOVERY_PORT + ", TCP " + tcpPort));
        return info();
    }

    public synchronized void stop() {
        running = false;
        if (scheduler != null) {
            scheduler.shutdownNow();
            scheduler = null;
        }
        if (udpSocket != null) {
            udpSocket.close();
            udpSocket = null;
        }
        if (multicastLock != null) {
            multicastLock.release();
            multicastLock = null;
        }
        if (serverSocket != null) {
            try {
                serverSocket.close();
            } catch (IOException ignored) {
            }
            serverSocket = null;
        }
        for (LanSession session : new ArrayList<>(sessions.values())) {
            session.close("Serviço encerrado");
        }
        sessions.clear();
        for (LanSession session : new ArrayList<>(inbound)) {
            session.close("Serviço encerrado");
        }
        inbound.clear();
        alarm.stop();
        TorchController.release(context);
        unregisterClipboardListener();
        roster.clear();
        tcpPort = 0;
    }

    public boolean isRunning() {
        return running;
    }

    /* ---------------- eventos do sistema (notificações, SMS, chamadas) ---------------- */

    /** Repassa um evento capturado por serviço/receiver para os aparelhos pareados. */
    public static void forwardSystemEvent(JSONObject payload) {
        LanEngine engine = instance;
        if (engine != null) engine.broadcastSystemEvent(payload);
    }

    private void broadcastSystemEvent(JSONObject payload) {
        if (payload == null) return;
        String type = payload.optString("t");
        if (type.isEmpty()) return;
        for (LanSession session : sessions.values()) {
            if (!session.isReady()) continue;
            try {
                session.send(new JSONObject(payload.toString()));
            } catch (Exception ignored) {
            }
        }
    }

    private void registerPhoneListener() {
        if (phoneListener != null) return;
        if (context.checkSelfPermission(android.Manifest.permission.READ_PHONE_STATE)
                != PackageManager.PERMISSION_GRANTED) return;
        try {
            TelephonyManager telephony =
                    (TelephonyManager) context.getSystemService(Context.TELEPHONY_SERVICE);
            if (telephony == null) return;
            phoneListener = new PhoneStateListener() {
                @Override
                public void onCallStateChanged(int state, String phoneNumber) {
                    String label = state == TelephonyManager.CALL_STATE_RINGING ? "ringing"
                            : state == TelephonyManager.CALL_STATE_OFFHOOK ? "active" : "idle";
                    if (label.equals(lastCallState)) return;
                    lastCallState = label;
                    JSONObject payload = new JSONObject();
                    try {
                        payload.put("t", "call");
                        payload.put("state", label);
                        payload.put("number", phoneNumber == null ? "" : phoneNumber);
                    } catch (Exception ignored) {
                    }
                    broadcastSystemEvent(payload);
                    JSONObject event = LanSession.event("call", "state", label);
                    try {
                        event.put("number", phoneNumber == null ? "" : phoneNumber);
                    } catch (Exception ignored) {
                    }
                    emit(event);
                }
            };
            telephony.listen(phoneListener, PhoneStateListener.LISTEN_CALL_STATE);
        } catch (Exception ignored) {
        }
    }

    /* ---------------- SSID e acesso a arquivos ---------------- */

    /** Nome da rede Wi-Fi atual (exige permissão de localização nas versões novas). */
    public String currentSsid() {
        try {
            WifiManager wifi = (WifiManager) context.getSystemService(Context.WIFI_SERVICE);
            if (wifi == null) return "";
            WifiInfo info = wifi.getConnectionInfo();
            if (info == null) return "";
            String ssid = info.getSSID();
            if (ssid == null) return "";
            if (ssid.startsWith("\"") && ssid.endsWith("\"") && ssid.length() > 1) {
                ssid = ssid.substring(1, ssid.length() - 1);
            }
            return "<unknown ssid>".equals(ssid) ? "" : ssid;
        } catch (Exception error) {
            return "";
        }
    }

    /** O usuário concedeu acesso às notificações nas Configurações do Android? */
    public boolean hasNotificationAccess() {
        try {
            String enabled = Settings.Secure.getString(
                    context.getContentResolver(), "enabled_notification_listeners");
            return enabled != null && enabled.contains(context.getPackageName());
        } catch (Exception error) {
            return false;
        }
    }

    public void openNotificationSettings() {
        try {
            Intent intent = new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(intent);
        } catch (Exception error) {
            emit(LanSession.event("log", "message",
                    "Não foi possível abrir as configurações de notificações: " + error.getMessage()));
        }
    }

    /** Acesso total a arquivos (Android 11+), usado pela navegação remota. */
    public boolean hasAllFilesAccess() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return true;
        try {
            return Environment.isExternalStorageManager();
        } catch (Exception error) {
            return false;
        }
    }

    public void openAllFilesAccessSettings() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return;
        try {
            Intent intent = new Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION);
            intent.setData(Uri.parse("package:" + context.getPackageName()));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(intent);
        } catch (Exception error) {
            try {
                Intent intent = new Intent(Settings.ACTION_MANAGE_ALL_FILES_ACCESS_PERMISSION);
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                context.startActivity(intent);
            } catch (Exception ignored) {
            }
        }
    }

    private void acquireMulticastLock() {
        try {
            WifiManager wifi = (WifiManager) context.getSystemService(Context.WIFI_SERVICE);
            if (wifi != null) {
                WifiManager.MulticastLock lock = wifi.createMulticastLock("pad2ps-connect");
                lock.setReferenceCounted(false);
                lock.acquire();
                multicastLock = new MulticastLock(lock);
            }
        } catch (Exception ignored) {
        }
    }

    /* ---------------- identity ---------------- */

    public JSONObject info() {
        JSONObject result = new JSONObject();
        try {
            result.put("deviceId", deviceId);
            result.put("deviceName", deviceName);
            result.put("tcpPort", tcpPort);
            result.put("sessionPin", "");
            JSONArray addresses = new JSONArray();
            for (String address : localAddresses()) addresses.put(address);
            result.put("addresses", addresses);
        } catch (Exception ignored) {
        }
        return result;
    }

    @Override
    public JSONObject identity() {
        JSONObject object = new JSONObject();
        JSONObject battery = LanSpecs.battery(context);
        try {
            object.put("id", deviceId);
            object.put("name", deviceName);
            object.put("deviceType", "mobile");
            object.put("kind", "phone");
            object.put("os", LanSpecs.osLabel());
            object.put("port", tcpPort);
            object.put("fingerprint", LanCrypto.fingerprint(deviceSecret));
            object.put("battery", battery.opt("percentage"));
            object.put("charging", battery.optBoolean("charging"));
        } catch (Exception ignored) {
        }
        return object;
    }

    @Override
    public String sessionPin() {
        // Não existe PIN estático: o código é derivado da sessão de pareamento.
        return "";
    }

    public String pairToken() {
        return pairToken;
    }

    private List<String> localAddresses() {
        List<String> result = new ArrayList<>();
        String preferred = preferredLocalAddress();
        if (!preferred.isEmpty()) result.add(preferred);
        try {
            for (NetworkInterface networkInterface : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                if (!networkInterface.isUp() || networkInterface.isLoopback()) continue;
                for (InetAddress address : Collections.list(networkInterface.getInetAddresses())) {
                    if (!address.isLoopbackAddress() && address.getAddress().length == 4) {
                        String ip = address.getHostAddress();
                        if (!result.contains(ip)) result.add(ip);
                    }
                }
            }
        } catch (Exception ignored) {
        }
        return result;
    }

    /** IP real da interface Wi-Fi (wlan0), ignorando bridges virtuais e loopback. */
    private String preferredLocalAddress() {
        String wifi = null;
        String physical = null;
        String fallback = null;
        try {
            for (NetworkInterface networkInterface : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                if (!networkInterface.isUp() || networkInterface.isLoopback()) continue;
                String iface = networkInterface.getName().toLowerCase(Locale.US);
                if (iface.startsWith("rmnet") || iface.startsWith("p2p")
                        || iface.startsWith("dummy") || iface.startsWith("tun")) continue;
                for (InetAddress address : Collections.list(networkInterface.getInetAddresses())) {
                    if (address.isLoopbackAddress() || address.getAddress().length != 4) continue;
                    String ip = address.getHostAddress();
                    if (ip.startsWith("169.254.")) continue;
                    if (fallback == null) fallback = ip;
                    if (iface.startsWith("wlan") || iface.startsWith("ap")) {
                        if (wifi == null) wifi = ip;
                    } else if (physical == null) {
                        physical = ip;
                    }
                }
            }
        } catch (Exception ignored) {
        }
        if (wifi != null) return wifi;
        if (physical != null) return physical;
        return fallback == null ? "" : fallback;
    }

    /* ---------------- discovery ---------------- */

    private List<InetAddress> broadcastAddresses() {
        Set<InetAddress> result = new HashSet<>();
        try {
            result.add(InetAddress.getByName("255.255.255.255"));
        } catch (Exception ignored) {
        }
        try {
            for (NetworkInterface networkInterface : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                if (!networkInterface.isUp() || networkInterface.isLoopback()) continue;
                for (InterfaceAddress address : networkInterface.getInterfaceAddresses()) {
                    InetAddress broadcast = address.getBroadcast();
                    if (broadcast != null) result.add(broadcast);
                }
            }
        } catch (Exception ignored) {
        }
        return new ArrayList<>(result);
    }

    private void sendDatagram(JSONObject payload, InetAddress address) {
        try {
            byte[] data = payload.toString().getBytes(StandardCharsets.UTF_8);
            DatagramPacket packet = new DatagramPacket(data, data.length, address, DISCOVERY_PORT);
            if (udpSocket != null) udpSocket.send(packet);
        } catch (Exception ignored) {
        }
    }

    private JSONObject announcePayload() {
        JSONObject payload = identity();
        try {
            payload.put("app", APP_TAG);
            payload.put("v", PROTOCOL_VERSION);
            payload.put("t", "announce");
            payload.put("ts", System.currentTimeMillis());
        } catch (Exception ignored) {
        }
        return payload;
    }

    private void announce() {
        if (!running || udpSocket == null) return;
        JSONObject payload = announcePayload();
        for (InetAddress address : broadcastAddresses()) {
            sendDatagram(payload, address);
        }
    }

    private void udpLoop() {
        byte[] buffer = new byte[8192];
        while (running && udpSocket != null) {
            try {
                DatagramPacket packet = new DatagramPacket(buffer, buffer.length);
                udpSocket.receive(packet);
                String text = new String(packet.getData(), 0, packet.getLength(), StandardCharsets.UTF_8);
                JSONObject message = new JSONObject(text);
                if (!APP_TAG.equals(message.optString("app"))) continue;
                if (message.optInt("v") != PROTOCOL_VERSION) continue;
                if (deviceId.equals(message.optString("id"))) continue;

                if ("discover".equals(message.optString("t"))) {
                    sendDatagram(announcePayload(), packet.getAddress());
                    continue;
                }
                if (!"announce".equals(message.optString("t"))) continue;

                JSONObject device = new JSONObject();
                device.put("id", message.optString("id"));
                device.put("name", message.optString("name", "Dispositivo"));
                device.put("deviceType", "pc".equals(message.optString("deviceType")) ? "pc" : "mobile");
                device.put("kind", message.optString("kind", "desktop"));
                device.put("os", message.optString("os"));
                device.put("ip", packet.getAddress().getHostAddress());
                device.put("port", message.optInt("port"));
                device.put("fingerprint", message.optString("fingerprint"));
                // Nenhum PIN é anunciado: o código só existe na sessão TCP.
                device.put("pin", "");
                device.put("battery", message.opt("battery"));
                device.put("charging", message.optBoolean("charging"));
                device.put("online", true);
                device.put("paired", pairedRecord(device.optString("id")) != null);
                device.put("lastSeenAt", System.currentTimeMillis());
                roster.put(device.optString("id"), device);
                emit(LanSession.event("device", "device", device));
            } catch (Exception ignored) {
            }
        }
    }

    private void sweep() {
        long now = System.currentTimeMillis();
        List<String> expired = new ArrayList<>();
        for (Map.Entry<String, JSONObject> entry : roster.entrySet()) {
            if (now - entry.getValue().optLong("lastSeenAt", 0) > DEVICE_TTL_MS) expired.add(entry.getKey());
        }
        for (String id : expired) {
            roster.remove(id);
            emit(LanSession.event("device:lost", "id", id));
        }
    }

    public JSONArray scan(int timeoutMs) {
        if (!running) return new JSONArray();
        JSONObject discover = announcePayload();
        try {
            discover.put("t", "discover");
        } catch (Exception ignored) {
        }
        for (InetAddress address : broadcastAddresses()) sendDatagram(discover, address);
        announce();
        try {
            Thread.sleep(Math.max(500, timeoutMs));
        } catch (InterruptedException ignored) {
            Thread.currentThread().interrupt();
        }
        JSONArray devices = new JSONArray();
        for (JSONObject device : roster.values()) devices.put(device);
        return devices;
    }

    public JSONArray devicesArray() {
        JSONArray devices = new JSONArray();
        for (JSONObject device : roster.values()) devices.put(device);
        return devices;
    }

    /* ---------------- inbound connections ---------------- */

    private void acceptLoop() {
        while (running && serverSocket != null) {
            try {
                Socket socket = serverSocket.accept();
                socket.setSoTimeout(0);
                LanSession session = new LanSession(socket, "responder", this, false, pairToken);
                inbound.add(session);
                session.start();
            } catch (Exception error) {
                if (running) {
                    emit(LanSession.event("log", "message", "Falha ao aceitar conexão: " + error.getMessage()));
                }
            }
        }
    }

    @Override
    public void onSessionReady(LanSession session) {
        pendingPairs.remove(session.remoteId(), session);
        sessions.put(session.remoteId(), session);
        JSONObject device = session.remoteDevice();
        emit(LanSession.event("device", "device", device));
        emit(LanSession.event("log", "message", "Sessão segura estabelecida com "
                + device.optString("name") + " (" + device.optString("ip") + ")"));
        try {
            session.send(LanSession.event("module:state", "modules", modules()));
        } catch (Exception ignored) {
        }
    }

    /* ---------------- módulos do barramento ---------------- */

    private static final String MODULES_KEY = "modules";
    private static final String[] MODULE_IDS = {
            "findDevice", "commands", "clipboard", "files", "media", "notifications",
            "sms", "specs", "input", "automations", "moduleManager",
            "taskManager", "powerSession", "deviceFinder", "appAudioMixer", "richNotifications",
            "remoteFileBrowser", "wirelessAudioSink", "remoteCameraMic", "screenMirror"
    };

    /** Módulos de streaming nascem desligados (economia de bateria e CPU). */
    private static final java.util.Set<String> DEFAULT_OFF = new java.util.HashSet<>(java.util.Arrays.asList(
            "wirelessAudioSink", "remoteCameraMic", "screenMirror"
    ));

    /** Estado ativo/inativo dos módulos (persistido em SharedPreferences). */
    public JSONObject modules() {
        JSONObject stored = null;
        try {
            stored = new JSONObject(prefs.getString(MODULES_KEY, "{}"));
        } catch (Exception ignored) {
        }
        JSONObject result = new JSONObject();
        for (String id : MODULE_IDS) {
            boolean fallback = !DEFAULT_OFF.contains(id);
            boolean enabled = stored == null || !stored.has(id) ? fallback : stored.optBoolean(id, fallback);
            try {
                result.put(id, enabled);
            } catch (Exception ignored) {
            }
        }
        return result;
    }

    public synchronized JSONObject setModules(JSONObject partial) {
        JSONObject next = modules();
        if (partial != null) {
            java.util.Iterator<String> keys = partial.keys();
            while (keys.hasNext()) {
                String key = keys.next();
                try {
                    next.put(key, partial.optBoolean(key, true));
                } catch (Exception ignored) {
                }
            }
        }
        prefs.edit().putString(MODULES_KEY, next.toString()).apply();
        for (LanSession session : sessions.values()) {
            if (session.isReady()) {
                try {
                    session.send(LanSession.event("module:state", "modules", next));
                } catch (Exception ignored) {
                }
            }
        }
        emit(LanSession.event("modules:updated", "modules", next));
        return next;
    }

    /**
     * Envia sinalização WebRTC (offer/answer/candidate) ao Desktop. A mídia em si
     * não passa pelo barramento: apenas o handshake, sempre com ACK e gate.
     */
    public JSONObject sendRtcSignal(String type, JSONObject signal) {
        JSONObject result = new JSONObject();
        String module = moduleForType(type);
        try {
            if (module.isEmpty()) {
                result.put("ok", false);
                result.put("error", "tipo_desconhecido");
                return result;
            }
            if (!moduleEnabled(module)) {
                result.put("ok", false);
                result.put("error", "module_disabled");
                return result;
            }
            JSONObject fields = new JSONObject();
            fields.put("signal", signal == null ? new JSONObject() : signal);
            boolean sent = false;
            for (LanSession session : sessions.values()) {
                if (!session.isReady()) continue;
                JSONObject ack = session.sendAction(type, module, fields, 10000);
                result.put("ack", ack);
                sent = true;
            }
            result.put("ok", sent);
            if (!sent) result.put("error", "sem_sessao");
        } catch (Exception error) {
            try {
                result.put("ok", false);
                result.put("error", error.getMessage());
            } catch (Exception ignored) {
            }
        }
        return result;
    }

    private boolean moduleEnabled(String moduleId) {
        if (moduleId == null || moduleId.isEmpty()) return true;
        return modules().optBoolean(moduleId, true);
    }

    private static String moduleForType(String type) {
        switch (type == null ? "" : type) {
            case "command":
                return "commands";
            case "media":
                return "media";
            case "sms":
                return "sms";
            case "input":
            case "shortcut":
            case "slide":
                return "input";
            case "ping":
            case "alarm":
            case "alarm:stop":
                return "findDevice";
            case "notification":
            case "call":
                return "notifications";
            case "task:list":
            case "task:kill":
                return "taskManager";
            case "power:info":
            case "power:wol":
            case "power:session":
                return "powerSession";
            case "finder:torch":
            case "finder:alert":
                return "deviceFinder";
            case "audio:mixer":
            case "audio:stream":
                return "appAudioMixer";
            case "rich:action":
                return "richNotifications";
            case "fs:list":
            case "fs:mkdir":
            case "fs:rename":
            case "fs:delete":
            case "fs:download":
            case "fs:upload":
                return "remoteFileBrowser";
            case "audio:start":
            case "audio:stop":
            case "audio:stats":
            case "rtc:audio":
                return "wirelessAudioSink";
            case "rtc:camera":
                return "remoteCameraMic";
            case "rtc:screen":
            case "pointer:click":
                return "screenMirror";
            default:
                return "";
        }
    }

    /** Executa a ação recebida do PC e responde com ACK (inclusive quando não é possível). */
    @Override
    public void onRemoteAction(LanSession session, String type, JSONObject message) {
        final String id = message.optString("id");
        final String module = moduleForType(type);
        if (!moduleEnabled(module)) {
            session.sendAck(id, module, type, false, null, "module_disabled");
            emit(LanSession.event("log", "message", "Ação " + type + " recusada: módulo desativado"));
            return;
        }
        try {
            switch (type) {
                case "media": {
                    String action = message.optString("action", "playpause");
                    JSONObject result = dispatchMedia(action, message.optDouble("value", 0));
                    session.sendAck(id, module, type, result.optBoolean("ok", false), result,
                            result.optString("error", ""));
                    emit(LanSession.event("media:control", "action", action));
                    break;
                }
                case "slide": {
                    boolean forward = message.optLong("value", 0) >= 0;
                    JSONObject result = dispatchMedia(forward ? "next" : "prev", 0);
                    session.sendAck(id, module, type, result.optBoolean("ok", false), result,
                            result.optString("error", ""));
                    break;
                }
                case "sms": {
                    JSONObject result = sendSmsText(message.optString("to", ""), message.optString("text", ""));
                    session.sendAck(id, module, type, result.optBoolean("ok", false), result,
                            result.optString("error", ""));
                    break;
                }
                case "task:list":
                case "task:kill": {
                    session.sendAck(id, module, type, false, null, "requires_desktop");
                    emit(LanSession.event("log", "message",
                            "Gerenciador de tarefas disponível apenas no Desktop."));
                    break;
                }
                case "power:session": {
                    session.sendAck(id, module, type, false, null, "requires_desktop");
                    emit(LanSession.event("log", "message",
                            "Controle de sessão do PC disponível apenas no Desktop."));
                    break;
                }
                case "power:info": {
                    JSONObject info = savePowerInfo(message);
                    session.sendAck(id, module, type, true, info, "");
                    break;
                }
                case "power:wol": {
                    JSONObject result = wakeOnLan(message.optString("mac", ""),
                            message.optString("broadcast", ""));
                    session.sendAck(id, module, type, result.optBoolean("ok", false), result,
                            result.optString("error", ""));
                    break;
                }
                case "finder:torch": {
                    JSONObject result = TorchController.setTorch(context,
                            message.optBoolean("on", false), message.optBoolean("blink", false),
                            message.optLong("durationMs", 15000));
                    session.sendAck(id, module, type, result.optBoolean("ok", false), result,
                            result.optString("error", ""));
                    break;
                }
                case "finder:alert": {
                    String text = message.optString("message", "");
                    long duration = message.optLong("durationMs", 30000);
                    FinderAlertActivity.show(context, text, duration);
                    JSONObject result = new JSONObject();
                    result.put("ok", true);
                    result.put("message", text);
                    session.sendAck(id, module, type, true, result, "");
                    emit(LanSession.event("log", "message",
                            "Alerta de localização exibido em tela cheia."));
                    break;
                }
                case "audio:mixer":
                case "audio:stream": {
                    session.sendAck(id, module, type, false, null, "requires_desktop");
                    emit(LanSession.event("log", "message",
                            "Mixer por aplicativo disponível apenas no Desktop."));
                    break;
                }
                case "rich:action": {
                    JSONObject result = Pad2PSNotificationListener.performAction(
                            message.optString("notifId", ""),
                            message.optInt("actionIndex", 0),
                            message.optString("replyText", ""));
                    session.sendAck(id, module, type, result.optBoolean("ok", false), result,
                            result.optString("error", ""));
                    break;
                }
                case "fs:list": {
                    JSONObject listing = LanFileBrowser.list(message.optString("path", ""));
                    session.sendAck(id, module, type, true, listing, "");
                    break;
                }
                case "fs:mkdir": {
                    JSONObject created = LanFileBrowser.mkdir(
                            message.optString("path", ""), message.optString("name", ""));
                    session.sendAck(id, module, type, true, created, "");
                    break;
                }
                case "fs:rename": {
                    JSONObject renamed = LanFileBrowser.rename(
                            message.optString("path", ""), message.optString("name", ""));
                    session.sendAck(id, module, type, true, renamed, "");
                    break;
                }
                case "fs:delete": {
                    JSONObject removed = LanFileBrowser.delete(message.optString("path", ""));
                    session.sendAck(id, module, type, true, removed, "");
                    break;
                }
                case "fs:download": {
                    java.io.File file = LanFileBrowser.resolve(message.optString("path", ""));
                    if (file.isDirectory()) {
                        session.sendAck(id, module, type, false, null, "nao_e_arquivo");
                        break;
                    }
                    String transferId = session.sendFile(file, file.getName());
                    JSONObject result = new JSONObject();
                    result.put("transferId", transferId);
                    result.put("name", file.getName());
                    result.put("size", file.length());
                    session.sendAck(id, module, type, true, result, "");
                    break;
                }
                case "audio:start": {
                    int bufferMs = "stable".equalsIgnoreCase(message.optString("quality", "low")) ? 240 : 60;
                    JSONObject result = LanAudioPlayer.start(
                            message.optInt("port", 1717), 48000, 2, bufferMs);
                    session.sendAck(id, module, type, result.optBoolean("ok", false), result,
                            result.optString("error", ""));
                    if (result.optBoolean("ok", false)) {
                        emit(LanSession.event("log", "message",
                                "Áudio do PC chegando em tempo real (UDP " + message.optInt("port", 1717) + ")."));
                    }
                    break;
                }
                case "audio:stop": {
                    JSONObject result = LanAudioPlayer.stop();
                    session.sendAck(id, module, type, true, result, "");
                    break;
                }
                case "audio:stats": {
                    session.sendAck(id, module, type, true, LanAudioPlayer.status(), "");
                    break;
                }
                case "rtc:audio":
                case "rtc:camera":
                case "rtc:screen": {
                    JSONObject relay = new JSONObject();
                    relay.put("module", module);
                    relay.put("signal", message.optJSONObject("signal") == null
                            ? new JSONObject() : message.optJSONObject("signal"));
                    emit(LanSession.event("rtc:signal", "signal", relay));
                    session.sendAck(id, module, type, true, new JSONObject().put("relayed", true), "");
                    break;
                }
                case "pointer:click": {
                    session.sendAck(id, module, type, false, null, "requires_desktop");
                    emit(LanSession.event("log", "message",
                            "Controle do cursor disponível apenas no Desktop."));
                    break;
                }
                case "command": {
                    session.sendAck(id, module, type, false, null, "commands_not_supported_on_android");
                    emit(LanSession.event("log", "message",
                            "Comando remoto não executado: shell remoto é recurso do Desktop."));
                    break;
                }
                default: {
                    session.sendAck(id, module, type, false, null, "input_not_supported_on_android");
                    emit(LanSession.event("log", "message",
                            "Entrada remota exige serviço de acessibilidade no Android."));
                    break;
                }
            }
        } catch (Exception error) {
            session.sendAck(id, module, type, false, null, error.getMessage());
        }
    }

    @Override
    public void onModulesReceived(JSONObject modules) {
        if (modules == null) return;
        JSONObject current = modules();
        java.util.Iterator<String> keys = modules.keys();
        while (keys.hasNext()) {
            String key = keys.next();
            try {
                current.put(key, modules.optBoolean(key, true));
            } catch (Exception ignored) {
            }
        }
        prefs.edit().putString(MODULES_KEY, current.toString()).apply();
        emit(LanSession.event("modules:remote", "modules", current));
    }

    @Override
    public void onCommandsReceived(JSONArray commands) {
        if (commands == null) return;
        prefs.edit().putString("commands", commands.toString()).apply();
        emit(LanSession.event("commands:updated", "commands", commands));
    }

    /** Controle multimídia real via AudioManager (media keys e volume do stream musical). */
    private JSONObject dispatchMedia(String action, double value) {
        JSONObject result = new JSONObject();
        try {
            AudioManager audio = (AudioManager) context.getSystemService(Context.AUDIO_SERVICE);
            String normalized = action == null ? "" : action.toLowerCase(Locale.US);
            if (audio == null) {
                result.put("ok", false);
                result.put("error", "audio_manager_indisponivel");
                return result;
            }
            switch (normalized) {
                case "play":
                    mediaKey(audio, KeyEvent.KEYCODE_MEDIA_PLAY);
                    break;
                case "pause":
                    mediaKey(audio, KeyEvent.KEYCODE_MEDIA_PAUSE);
                    break;
                case "playpause":
                case "play-pause":
                case "toggle":
                    mediaKey(audio, KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE);
                    break;
                case "next":
                    mediaKey(audio, KeyEvent.KEYCODE_MEDIA_NEXT);
                    break;
                case "prev":
                case "previous":
                    mediaKey(audio, KeyEvent.KEYCODE_MEDIA_PREVIOUS);
                    break;
                case "volume": {
                    int max = audio.getStreamMaxVolume(AudioManager.STREAM_MUSIC);
                    int target = (int) Math.round(Math.max(0, Math.min(100, value)) / 100.0 * max);
                    audio.setStreamVolume(AudioManager.STREAM_MUSIC, target, AudioManager.FLAG_SHOW_UI);
                    result.put("volume", Math.round(value));
                    break;
                }
                case "mute":
                    audio.setStreamVolume(AudioManager.STREAM_MUSIC, 0, AudioManager.FLAG_SHOW_UI);
                    result.put("muted", true);
                    break;
                default:
                    result.put("ok", false);
                    result.put("error", "acao_desconhecida:" + action);
                    return result;
            }
            result.put("ok", true);
            result.put("action", normalized);
        } catch (Exception error) {
            try {
                result.put("ok", false);
                result.put("error", error.getMessage());
            } catch (Exception ignored) {
            }
        }
        return result;
    }

    private void mediaKey(AudioManager audio, int keyCode) {
        audio.dispatchMediaKeyEvent(new KeyEvent(KeyEvent.ACTION_DOWN, keyCode));
        audio.dispatchMediaKeyEvent(new KeyEvent(KeyEvent.ACTION_UP, keyCode));
    }

    /** Envia SMS real quando a permissão SEND_SMS foi concedida; senão devolve erro explícito. */
    private JSONObject sendSmsText(String to, String text) {
        JSONObject result = new JSONObject();
        try {
            String recipient = to == null ? "" : to.trim();
            String body = text == null ? "" : text;
            if (recipient.isEmpty()) {
                int split = body.indexOf(':');
                if (split > 0) {
                    recipient = body.substring(0, split).trim();
                    body = body.substring(split + 1).trim();
                }
            }
            if (recipient.isEmpty() || body.isEmpty()) {
                result.put("ok", false);
                result.put("error", "destinatario_ou_texto_ausente");
                return result;
            }
            if (context.checkSelfPermission(android.Manifest.permission.SEND_SMS)
                    != PackageManager.PERMISSION_GRANTED) {
                result.put("ok", false);
                result.put("error", "sms_permission_denied");
                return result;
            }
            SmsManager.getDefault().sendTextMessage(recipient, null, body, null, null);
            result.put("ok", true);
            result.put("to", recipient);
            emit(LanSession.event("log", "message", "SMS enviado para " + recipient));
        } catch (Exception error) {
            try {
                result.put("ok", false);
                result.put("error", error.getMessage());
            } catch (Exception ignored) {
            }
        }
        return result;
    }

    @Override
    public void onSessionClosed(LanSession session) {
        pendingPairs.remove(session.remoteId(), session);
        sessions.remove(session.remoteId(), session);
        inbound.remove(session);
    }

    @Override
    public void onPairingPending(LanSession session, String code) {
        String remoteId = session.remoteId();
        if (remoteId == null || remoteId.isEmpty()) return;
        pendingPairs.put(remoteId, session);
        JSONObject device = session.remoteDevice();
        try {
            device.put("paired", false);
            device.put("pin", code);
        } catch (Exception ignored) {
        }
        JSONObject event = LanSession.event("pairing:incoming", "device", device);
        try {
            event.put("code", code);
        } catch (Exception ignored) {
        }
        emit(event);
        notifyPairingRequest(device, code);
        emit(LanSession.event("log", "message",
                "Solicitação de pareamento de " + device.optString("name")
                        + " — código " + code + " — confirme nos dois aparelhos"));
    }

    /** Notificação de sistema com Aceitar/Recusar para o modal em primeiro plano. */
    private void notifyPairingRequest(JSONObject device, String code) {
        try {
            String name = device.optString("name", "Dispositivo");
            String remoteId = device.optString("id");
            NotificationManager manager =
                    (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (manager == null) return;

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                NotificationChannel channel = new NotificationChannel(PAIRING_CHANNEL,
                        "Solicitações de pareamento", NotificationManager.IMPORTANCE_HIGH);
                channel.setDescription("Avisos de pareamento do Pad2PS Connect");
                manager.createNotificationChannel(channel);
            }

            int flags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                flags |= PendingIntent.FLAG_IMMUTABLE;
            }

            Intent open = new Intent(context, MainActivity.class);
            open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            PendingIntent content = PendingIntent.getActivity(context, 1716, open, flags);

            Intent accept = new Intent(context, PairingActionReceiver.class)
                    .setAction(PairingActionReceiver.ACTION_ACCEPT)
                    .putExtra(PairingActionReceiver.EXTRA_DEVICE_ID, remoteId);
            Intent reject = new Intent(context, PairingActionReceiver.class)
                    .setAction(PairingActionReceiver.ACTION_REJECT)
                    .putExtra(PairingActionReceiver.EXTRA_DEVICE_ID, remoteId);

            String text = "Dispositivo " + name + " deseja parear — Código: " + code;
            NotificationCompat.Builder builder = new NotificationCompat.Builder(context, PAIRING_CHANNEL)
                    .setSmallIcon(context.getApplicationInfo().icon)
                    .setContentTitle("Solicitação de pareamento")
                    .setContentText(text)
                    .setStyle(new NotificationCompat.BigTextStyle().bigText(text))
                    .setPriority(NotificationCompat.PRIORITY_HIGH)
                    .setCategory(NotificationCompat.CATEGORY_CALL)
                    .setVibrate(new long[]{0, 300, 150, 300})
                    .setAutoCancel(true)
                    .setContentIntent(content)
                    .addAction(0, "Aceitar",
                            PendingIntent.getBroadcast(context, 1717, accept, flags))
                    .addAction(0, "Recusar",
                            PendingIntent.getBroadcast(context, 1718, reject, flags));
            manager.notify(PAIRING_NOTIFICATION_ID, builder.build());
        } catch (Exception ignored) {
            // Notificação é complementar ao modal em primeiro plano.
        }
    }

    /** Ação dos botões Aceitar/Recusar da notificação de pareamento. */
    static void handlePairingNotification(String action, String remoteId) {
        LanEngine engine = instance;
        if (engine == null || remoteId == null || remoteId.isEmpty()) return;
        new Thread(() -> {
            try {
                if (PairingActionReceiver.ACTION_ACCEPT.equals(action)) {
                    engine.acceptPairing(remoteId);
                } else {
                    engine.rejectPairing(remoteId);
                }
            } catch (Exception ignored) {
            }
        }, "pad2ps-pair-action").start();
    }

    @Override
    public void onSpecsRequested(LanSession session) {
        try {
            session.send(LanSession.event("specs", "specs", LanSpecs.localSpecs(context, deviceId, deviceName)));
        } catch (Exception ignored) {
        }
    }

    @Override
    public void onFileDownloadRequested(LanSession session, String path) {
        emit(LanSession.event("log", "message",
                "Download remoto de arquivos não é permitido no Android (" + path + ")"));
    }

    /* ---------------- pairing ---------------- */

    public JSONObject pairedMap() {
        try {
            return new JSONObject(prefs.getString("paired", "{}"));
        } catch (Exception error) {
            return new JSONObject();
        }
    }

    @Override
    public JSONObject pairedRecord(String remoteId) {
        return pairedMap().optJSONObject(remoteId);
    }

    @Override
    public void savePaired(JSONObject remote, String pairKey) {
        JSONObject map = pairedMap();
        try {
            JSONObject record = new JSONObject();
            record.put("pairKey", pairKey);
            record.put("name", remote.optString("name", "Dispositivo"));
            record.put("fingerprint", remote.optString("fingerprint"));
            record.put("lastIp", remote.optString("ip", ""));
            record.put("pairedAt", new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", Locale.US).format(new Date()));
            map.put(remote.optString("id"), record);
            prefs.edit().putString("paired", map.toString()).apply();
            roster.put(remote.optString("id"), remote);
        } catch (Exception ignored) {
        }
    }

    @Override
    public void touchPaired(String remoteId, String ip) {
        JSONObject map = pairedMap();
        JSONObject record = map.optJSONObject(remoteId);
        if (record == null) return;
        try {
            record.put("lastIp", ip);
            prefs.edit().putString("paired", map.toString()).apply();
        } catch (Exception ignored) {
        }
    }

    private LanSession findPending(String remoteId) {
        LanSession pending = pendingPairs.get(remoteId);
        if (pending != null && pending.hasPendingPair()) return pending;
        synchronized (inbound) {
            for (LanSession session : inbound) {
                if (session.hasPendingPair() && session.remoteId().equals(remoteId)) return session;
            }
        }
        return null;
    }

    /**
     * Abre a sessão de pareamento por código SAS. `ip`/`port` permitem parear com
     * o destino lido do QR Code, mesmo sem anúncio UDP na rede.
     */
    public JSONObject pair(String remoteId, String ip, int port, String deviceName,
            String token, long timeoutMs) throws Exception {
        JSONObject peer = roster.get(remoteId);
        if (peer == null && ip != null && !ip.isEmpty() && port > 0) {
            peer = new JSONObject();
            peer.put("id", remoteId);
            peer.put("name", deviceName == null || deviceName.isEmpty() ? remoteId : deviceName);
            peer.put("deviceType", "pc");
            peer.put("kind", "desktop");
            peer.put("os", "");
            peer.put("ip", ip);
            peer.put("port", port);
            peer.put("paired", false);
            peer.put("online", true);
            roster.put(remoteId, peer);
        }
        if (peer == null) throw new IOException("Dispositivo não encontrado na rede. Faça nova varredura.");
        if (ip != null && !ip.isEmpty() && port > 0) {
            peer.put("ip", ip);
            peer.put("port", port);
        }

        LanSession session = new LanSession(
                connect(peer.optString("ip"), peer.optInt("port")), "initiator", this, true, token);
        session.start();
        long deadline = System.currentTimeMillis() + timeoutMs;
        while (System.currentTimeMillis() < deadline) {
            if (session.hasPendingPair()) break;
            if (session.isClosed()) throw new IOException("O outro dispositivo não aceitou a conexão.");
            Thread.sleep(120);
        }
        if (!session.hasPendingPair()) {
            session.close("Tempo esgotado ao pedir o pareamento");
            throw new IOException("O dispositivo não respondeu ao pedido de pareamento.");
        }
        JSONObject result = new JSONObject();
        result.put("ok", true);
        result.put("pending", true);
        return result;
    }

    public JSONObject acceptPairing(String remoteId) throws Exception {
        LanSession session = findPending(remoteId);
        if (session == null) throw new IOException("Nenhuma solicitação pendente deste dispositivo");
        session.acceptPairing();
        long deadline = System.currentTimeMillis() + 125_000L;
        while (System.currentTimeMillis() < deadline) {
            if (session.isReady()) break;
            if (session.isClosed()) {
                throw new IOException("O outro aparelho não confirmou o código a tempo.");
            }
            Thread.sleep(150);
        }
        if (!session.isReady()) {
            session.close("Tempo esgotado no pareamento");
            throw new IOException("Tempo esgotado. Confirme o mesmo código nos dois aparelhos.");
        }
        JSONObject device = session.remoteDevice();
        pendingPairs.remove(remoteId, session);
        sessions.put(remoteId, session);
        return device;
    }

    public void rejectPairing(String remoteId) {
        LanSession session = findPending(remoteId);
        pendingPairs.remove(remoteId);
        if (session != null) session.rejectPairing("Recusado pelo usuário");
    }

    /** IP real do Wi-Fi + porta TCP ativa + identidade + pairToken para o QR Code. */
    public JSONObject localEndpoint() {
        JSONObject endpoint = new JSONObject();
        try {
            endpoint.put("ip", preferredLocalAddress());
            endpoint.put("port", tcpPort);
            endpoint.put("deviceId", deviceId);
            endpoint.put("deviceName", deviceName);
            endpoint.put("pairToken", pairToken);
        } catch (Exception ignored) {
        }
        return endpoint;
    }

    /** Grava .txt/.pdf em Downloads/Pad2PS-Connect via MediaStore (Android 10+). */
    public JSONObject saveReport(String requestedName, String mime, String dataBase64)
            throws IOException {
        String name = sanitize(requestedName);
        byte[] data = android.util.Base64.decode(
                dataBase64 == null ? "" : dataBase64, android.util.Base64.NO_WRAP);
        String mimeType = mime == null || mime.isEmpty() ? mimeType(name) : mime;
        String display;

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            ContentResolver resolver = context.getContentResolver();
            ContentValues values = new ContentValues();
            values.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
            values.put(MediaStore.MediaColumns.MIME_TYPE, mimeType);
            values.put(MediaStore.MediaColumns.RELATIVE_PATH,
                    Environment.DIRECTORY_DOWNLOADS + "/Pad2PS-Connect");
            Uri uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
            if (uri == null) throw new IOException("Não foi possível criar o arquivo em Downloads");
            OutputStream stream = resolver.openOutputStream(uri);
            if (stream == null) throw new IOException("Falha ao abrir o destino em Downloads");
            try (OutputStream output = stream) {
                output.write(data);
            }
            display = "Download/Pad2PS-Connect/" + name;
        } else {
            File directory = new File(
                    Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS),
                    "Pad2PS-Connect");
            //noinspection ResultOfMethodCallIgnored
            directory.mkdirs();
            File destination = uniqueFile(directory, name);
            try (FileOutputStream output = new FileOutputStream(destination)) {
                output.write(data);
            }
            display = destination.getAbsolutePath();
        }

        emit(LanSession.event("log", "message", "Relatório gravado em " + display));
        JSONObject result = new JSONObject();
        try {
            result.put("ok", true);
            result.put("path", display);
        } catch (Exception ignored) {
        }
        return result;
    }

    public JSONObject unpair(String remoteId) {
        JSONObject map = pairedMap();
        map.remove(remoteId);
        prefs.edit().putString("paired", map.toString()).apply();
        LanSession session = sessions.remove(remoteId);
        if (session != null) session.close("Dispositivo removido do pareamento");
        JSONObject device = roster.get(remoteId);
        if (device != null) {
            try {
                device.put("paired", false);
            } catch (Exception ignored) {
            }
        }
        return device == null ? new JSONObject() : device;
    }

    /* ---------------- sessions ---------------- */

    private Socket connect(String ip, int port) throws IOException {
        if (ip == null || ip.isEmpty() || port <= 0) {
            throw new IOException("Endereço do dispositivo desconhecido. Faça nova varredura.");
        }
        Socket socket = new Socket();
        socket.connect(new InetSocketAddress(ip, port), 8000);
        socket.setTcpNoDelay(true);
        return socket;
    }

    private LanSession ensureSession(String remoteId) throws Exception {
        LanSession existing = sessions.get(remoteId);
        if (existing != null && existing.isReady()) return existing;
        JSONObject peer = roster.get(remoteId);
        if (peer == null) throw new IOException("Dispositivo offline. Atualize a varredura de rede.");
        if (pairedRecord(remoteId) == null) {
            throw new IOException("Dispositivo não pareado. Faça o pareamento por PIN.");
        }
        LanSession session = new LanSession(connect(peer.optString("ip"), peer.optInt("port")),
                "initiator", this, false, "");
        session.start();
        long deadline = System.currentTimeMillis() + 12_000;
        while (System.currentTimeMillis() < deadline) {
            if (session.isReady()) break;
            if (session.isClosed()) throw new IOException("O dispositivo encerrou a conexão.");
            Thread.sleep(120);
        }
        if (!session.isReady()) {
            session.close("Tempo esgotado na conexão");
            throw new IOException("Não foi possível abrir a sessão segura com o dispositivo.");
        }
        sessions.put(remoteId, session);
        return session;
    }

    public JSONObject ping(String remoteId) throws Exception {
        LanSession session = ensureSession(remoteId);
        long latency = session.ping(6000);
        JSONObject device = session.remoteDevice();
        device.put("latencyMs", latency);
        emit(LanSession.event("ping", "device", device, "latencyMs", latency));
        return device;
    }

    public void ring(String remoteId, long durationMs) throws Exception {
        LanSession session = ensureSession(remoteId);
        JSONObject frame = new JSONObject();
        frame.put("t", "alarm");
        frame.put("durationMs", durationMs);
        session.send(frame);
    }

    public void stopRing() {
        for (LanSession session : sessions.values()) {
            if (session.isReady()) {
                try {
                    session.send(LanSession.event("alarm:stop"));
                } catch (Exception ignored) {
                }
            }
        }
        alarm.stop();
    }

    public JSONArray sendFiles(String remoteId, JSONArray files) throws Exception {
        LanSession session = ensureSession(remoteId);
        JSONArray transferIds = new JSONArray();
        List<File> tempFiles = new ArrayList<>();
        try {
            for (int index = 0; index < files.length(); index++) {
                JSONObject entry = files.optJSONObject(index);
                if (entry == null) continue;
                String name = entry.optString("name", "arquivo");
                File file;
                if (entry.has("data") && !entry.isNull("data")) {
                    File outbox = new File(context.getCacheDir(), "pad2ps-outbox");
                    //noinspection ResultOfMethodCallIgnored
                    outbox.mkdirs();
                    file = new File(outbox, name);
                    byte[] bytes = android.util.Base64.decode(entry.optString("data"), android.util.Base64.NO_WRAP);
                    try (FileOutputStream stream = new FileOutputStream(file)) {
                        stream.write(bytes);
                    }
                    tempFiles.add(file);
                } else if (entry.has("path")) {
                    file = new File(entry.optString("path"));
                    if (!file.exists()) continue;
                } else {
                    continue;
                }
                transferIds.put(session.sendFile(file, name));
            }
        } finally {
            for (File temp : tempFiles) {
                //noinspection ResultOfMethodCallIgnored
                temp.delete();
            }
        }
        return transferIds;
    }

    public void sendText(String remoteId, String kind, String text, double value) throws Exception {
        LanSession session = ensureSession(remoteId);
        JSONObject frame = new JSONObject();
        switch (kind == null ? "" : kind) {
            case "clipboard":
                frame.put("t", "clipboard");
                frame.put("text", text);
                break;
            case "url":
                frame.put("t", "url");
                frame.put("url", text);
                break;
            case "input":
                frame.put("t", "input");
                frame.put("text", text);
                break;
            case "command":
                frame.put("t", "command");
                frame.put("command", text);
                break;
            case "media":
                frame.put("t", "media");
                frame.put("action", text);
                frame.put("value", (long) value);
                break;
            case "shortcut":
                frame.put("t", "shortcut");
                frame.put("action", text);
                break;
            case "slide":
                frame.put("t", "slide");
                frame.put("value", (long) value);
                break;
            case "sms":
                frame.put("t", "sms");
                frame.put("text", text);
                break;
            case "filedownload":
                frame.put("t", "filedownload");
                frame.put("path", text);
                break;
            default:
                throw new IOException("Tipo de mensagem desconhecido: " + kind);
        }
        session.send(frame);
    }

    /* ---------------- energia, lanterna e notificações ricas ---------------- */

    /** Guarda MAC/broadcast enviados pelo Desktop para acordá-lo depois. */
    private JSONObject savePowerInfo(JSONObject message) {
        JSONObject info = new JSONObject();
        try {
            String mac = message.optString("mac", "");
            String broadcast = message.optString("broadcast", "");
            info.put("mac", mac);
            info.put("broadcast", broadcast.isEmpty() ? "255.255.255.255" : broadcast);
            info.put("address", message.optString("address", ""));
            info.put("deviceName", message.optString("deviceName", ""));
            info.put("hostname", message.optString("hostname", ""));
            JSONObject stored = powerInfo();
            java.util.Iterator<String> keys = info.keys();
            while (keys.hasNext()) {
                String key = keys.next();
                String value = info.optString(key, "");
                if (!value.isEmpty()) stored.put(key, value);
            }
            prefs.edit().putString("power_info", stored.toString()).apply();
        } catch (Exception ignored) {
        }
        return info;
    }

    public JSONObject powerInfo() {
        try {
            return new JSONObject(prefs.getString("power_info", "{}"));
        } catch (Exception error) {
            return new JSONObject();
        }
    }

    /** Envia um Magic Packet (UDP 9) mesmo sem sessão ativa com o PC. */
    public JSONObject wakeOnLan(String mac, String broadcast) {
        JSONObject result = new JSONObject();
        DatagramSocket socket = null;
        try {
            String hex = mac == null ? "" : mac.replaceAll("[^0-9a-fA-F]", "");
            if (!hex.matches("[0-9a-fA-F]{12}")) {
                result.put("ok", false);
                result.put("error", "mac_invalido");
                return result;
            }
            byte[] macBytes = new byte[6];
            for (int index = 0; index < 6; index++) {
                macBytes[index] = (byte) Integer.parseInt(hex.substring(index * 2, index * 2 + 2), 16);
            }
            byte[] packet = new byte[102];
            for (int index = 0; index < 6; index++) packet[index] = (byte) 0xFF;
            for (int repeat = 0; repeat < 16; repeat++) {
                System.arraycopy(macBytes, 0, packet, 6 + repeat * 6, 6);
            }
            String target = broadcast == null || broadcast.trim().isEmpty()
                    ? "255.255.255.255" : broadcast.trim();
            socket = new DatagramSocket();
            socket.setBroadcast(true);
            socket.send(new DatagramPacket(packet, packet.length,
                    InetAddress.getByName(target), 9));
            result.put("ok", true);
            result.put("mac", hex.toUpperCase(Locale.US));
            result.put("broadcast", target);
            result.put("port", 9);
            emit(LanSession.event("log", "message",
                    "Magic Packet enviado para " + target + " (" + hex.toUpperCase(Locale.US) + ")"));
        } catch (Exception error) {
            try {
                result.put("ok", false);
                result.put("error", error.getMessage() == null ? "wol_failed" : error.getMessage());
            } catch (Exception ignored) {
            }
        } finally {
            if (socket != null) socket.close();
        }
        return result;
    }

    /** Executa uma ação de módulo no par e devolve o ACK real (bloqueante). */
    public JSONObject moduleAction(String remoteId, String type, JSONObject fields, long timeoutMs)
            throws Exception {
        LanSession session = ensureSession(remoteId);
        return session.sendAction(type, moduleForType(type), fields, timeoutMs);
    }

    public JSONObject localSpecs() {
        return LanSpecs.localSpecs(context, deviceId, deviceName);
    }

    public JSONObject requestRemoteSpecs(String remoteId) throws Exception {
        LanSession session = ensureSession(remoteId);
        specsResult = null;
        specsLatch = new CountDownLatch(1);
        session.send(LanSession.event("specs:request"));
        boolean received = specsLatch.await(8, TimeUnit.SECONDS);
        specsLatch = null;
        if (!received || specsResult == null) {
            throw new IOException("O dispositivo não respondeu com as especificações");
        }
        JSONObject result = new JSONObject(specsResult.toString());
        result.put("deviceId", remoteId);
        result.put("deviceName", session.remoteDevice().optString("name"));
        result.put("deviceType", session.remoteDevice().optString("deviceType", "pc"));
        result.put("source", "remote");
        return result;
    }

    /* ---------------- clipboard ---------------- */

    public void setClipboardSync(boolean enabled) {
        clipboardSync = enabled;
        if (enabled) registerClipboardListener();
        else unregisterClipboardListener();
    }

    private void registerClipboardListener() {
        if (clipboardListener != null) return;
        clipboardManager = (ClipboardManager) context.getSystemService(Context.CLIPBOARD_SERVICE);
        if (clipboardManager == null) return;
        clipboardListener = () -> {
            if (!clipboardSync) return;
            try {
                ClipData clip = clipboardManager.getPrimaryClip();
                if (clip == null || clip.getItemCount() == 0) return;
                CharSequence text = clip.getItemAt(0).coerceToText(context);
                if (text == null) return;
                String value = text.toString();
                if (value.isEmpty() || value.equals(lastClipboard)) return;
                lastClipboard = value;
                broadcastClipboard(value);
            } catch (Exception ignored) {
            }
        };
        clipboardManager.addPrimaryClipChangedListener(clipboardListener);
    }

    private void unregisterClipboardListener() {
        if (clipboardManager != null && clipboardListener != null) {
            try {
                clipboardManager.removePrimaryClipChangedListener(clipboardListener);
            } catch (Exception ignored) {
            }
        }
        clipboardListener = null;
    }

    public void writeClipboard(String text) {
        try {
            if (clipboardManager == null) {
                clipboardManager = (ClipboardManager) context.getSystemService(Context.CLIPBOARD_SERVICE);
            }
            if (clipboardManager == null) return;
            lastClipboard = text;
            clipboardManager.setPrimaryClip(ClipData.newPlainText("Pad2PS Connect", text));
        } catch (Exception ignored) {
        }
    }

    public void broadcastClipboard(String text) {
        if (text == null || text.trim().isEmpty()) return;
        for (LanSession session : sessions.values()) {
            if (session.isReady()) {
                try {
                    session.send(LanSession.event("clipboard", "text", text));
                } catch (Exception ignored) {
                }
            }
        }
    }

    public void openDownloads() {
        try {
            Intent intent = new Intent(android.app.DownloadManager.ACTION_VIEW_DOWNLOADS);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(intent);
        } catch (Exception error) {
            emit(LanSession.event("log", "message", "Não foi possível abrir a pasta Downloads: " + error.getMessage()));
        }
    }

    /* ---------------- incoming files ---------------- */

    @Override
    public boolean allowIncomingFiles() {
        return true;
    }

    @Override
    public LanSession.IncomingTarget openIncoming(String requestedName) throws IOException {
        String name = sanitize(requestedName);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            ContentResolver resolver = context.getContentResolver();
            ContentValues values = new ContentValues();
            values.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
            values.put(MediaStore.MediaColumns.MIME_TYPE, mimeType(name));
            values.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Pad2PS Connect");
            Uri uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
            if (uri != null) {
                OutputStream stream = resolver.openOutputStream(uri);
                if (stream != null) {
                    return new LanSession.IncomingTarget(
                            stream, "Download/Pad2PS Connect/" + name, null);
                }
            }
        }

        File directory = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS),
                "Pad2PS Connect");
        boolean canWritePublic = Build.VERSION.SDK_INT < Build.VERSION_CODES.M
                || context.checkSelfPermission(android.Manifest.permission.WRITE_EXTERNAL_STORAGE)
                == PackageManager.PERMISSION_GRANTED;
        if (!canWritePublic || (!directory.exists() && !directory.mkdirs())) {
            directory = new File(context.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), "Pad2PS Connect");
            //noinspection ResultOfMethodCallIgnored
            directory.mkdirs();
        }
        File destination = uniqueFile(directory, name);
        return new LanSession.IncomingTarget(new FileOutputStream(destination),
                destination.getAbsolutePath(), destination);
    }

    private String sanitize(String name) {
        String base = name == null || name.trim().isEmpty() ? "arquivo" : name.trim();
        base = base.replaceAll("[\\\\/:*?\"<>|\\u0000-\\u001f]", "_");
        return base.length() > 120 ? base.substring(base.length() - 120) : base;
    }

    private File uniqueFile(File directory, String name) {
        File candidate = new File(directory, name);
        int index = 1;
        String base = name;
        String extension = "";
        int dot = name.lastIndexOf('.');
        if (dot > 0) {
            base = name.substring(0, dot);
            extension = name.substring(dot);
        }
        while (candidate.exists()) {
            candidate = new File(directory, base + " (" + index + ")" + extension);
            index++;
        }
        return candidate;
    }

    private String mimeType(String name) {
        String lower = name.toLowerCase(Locale.US);
        if (lower.endsWith(".png")) return "image/png";
        if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
        if (lower.endsWith(".mp4")) return "video/mp4";
        if (lower.endsWith(".pdf")) return "application/pdf";
        if (lower.endsWith(".zip")) return "application/zip";
        if (lower.endsWith(".apk")) return "application/vnd.android.package-archive";
        return "application/octet-stream";
    }

    /* ---------------- events ---------------- */

    @Override
    public void emit(JSONObject event) {
        String type = event.optString("type");
        switch (type) {
            case "clipboard": {
                final String text = event.optString("text");
                lastClipboard = text;
                mainHandler.post(() -> writeClipboard(text));
                break;
            }
            case "url": {
                final String url = event.optString("url");
                mainHandler.post(() -> {
                    try {
                        Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        context.startActivity(intent);
                    } catch (Exception error) {
                        emit(LanSession.event("log", "message", "Link inválido: " + url));
                    }
                });
                break;
            }
            case "alarm":
                alarm.play(event.optLong("durationMs", 20000));
                break;
            case "alarm:stop":
                alarm.stop();
                break;
            case "specs": {
                specsResult = event.optJSONObject("specs");
                CountDownLatch latch = specsLatch;
                if (latch != null) latch.countDown();
                break;
            }
            default:
                break;
        }
        if (listener != null) listener.onEvent(event);
    }
}
