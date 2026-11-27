package com.rbtswift.pad2psconnect;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.security.KeyPair;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicReference;

/**
 * Sessão TCP do Pad2PS Connect (Android), simétrica ao desktop:
 * handshake ECDH + AES-GCM, mensagens de controle e transferência de arquivos.
 */
class LanSession {

    interface Host {
        JSONObject identity();

        String sessionPin();

        JSONObject pairedRecord(String deviceId);

        void savePaired(JSONObject remote, String pairKey);

        void touchPaired(String deviceId, String ip);

        void onSpecsRequested(LanSession session);

        /** Ação executável recebida do par (comando, mídia, SMS, entrada, slide). */
        void onRemoteAction(LanSession session, String type, JSONObject message);

        /** Estado dos módulos enviado pelo par. */
        void onModulesReceived(JSONObject modules);

        /** Lista de comandos cadastrados enviada pelo par. */
        void onCommandsReceived(JSONArray commands);

        void onSessionReady(LanSession session);

        void onSessionClosed(LanSession session);

        void onFileDownloadRequested(LanSession session, String path);

        /** Sessão aguardando a confirmação do código SAS nos dois aparelhos. */
        void onPairingPending(LanSession session, String code);

        IncomingTarget openIncoming(String name) throws IOException;

        boolean allowIncomingFiles();

        void emit(JSONObject event);
    }

    /** Destino de um arquivo recebido (MediaStore em API 29+, pasta pública em versões antigas). */
    static final class IncomingTarget {
        final OutputStream stream;
        final String path;
        final File file;

        IncomingTarget(OutputStream stream, String path, File file) {
            this.stream = stream;
            this.path = path;
            this.file = file;
        }

        void cleanup() {
            try {
                stream.close();
            } catch (Exception ignored) {
            }
            if (file != null) {
                //noinspection ResultOfMethodCallIgnored
                file.delete();
            }
        }
    }

    private static final int CHUNK_SIZE = 32 * 1024;
    private static final int MAX_FRAME = 4 * 1024 * 1024;
    private static final String APP_TAG = "Pad2PS-Connect";
    private static final int PROTOCOL_VERSION = 1;

    private final Socket socket;
    private final String role;
    private final Host host;
    /** Token secreto do QR Code desta sessão (pareamento automático). */
    private final String pairToken;
    private final InputStream input;
    private final OutputStream output;
    private final Object writeLock = new Object();
    private final AtomicBoolean closed = new AtomicBoolean(false);

    private final KeyPair keyPair;
    private JSONObject remote;
    private byte[] key;
    private byte[] transcript;
    private boolean ready;
    private boolean pairMode;
    private boolean pairRequested;
    private boolean pendingPair;
    private boolean pairLocalAccepted;
    private boolean pairRemoteAccepted;
    private String pairCode = "";

    private final Map<String, Incoming> incoming = new ConcurrentHashMap<>();
    private final Map<String, Outgoing> outgoing = new ConcurrentHashMap<>();
    private final Map<String, CountDownLatch> pings = new ConcurrentHashMap<>();
    /** ACKs pendentes de ações enviadas (id -> latch) e último resultado recebido. */
    private final Map<String, CountDownLatch> acks = new ConcurrentHashMap<>();
    private final Map<String, JSONObject> ackResults = new ConcurrentHashMap<>();

    private final class Incoming {
        final String transferId;
        final String name;
        final IncomingTarget target;
        final long size;
        final MessageDigest digest;
        long received;

        Incoming(String transferId, String name, IncomingTarget target, long size) throws Exception {
            this.transferId = transferId;
            this.name = name;
            this.target = target;
            this.size = size;
            this.digest = MessageDigest.getInstance("SHA-256");
        }
    }

    private final class Outgoing {
        final String transferId;
        final File file;
        final String name;
        final long size;
        final CountDownLatch accepted = new CountDownLatch(1);
        final AtomicReference<String> failure = new AtomicReference<>();

        Outgoing(String transferId, File file, String name, long size) {
            this.transferId = transferId;
            this.file = file;
            this.name = name;
            this.size = size;
        }
    }

    LanSession(Socket socket, String role, Host host, boolean pairMode, String pairToken)
            throws Exception {
        this.socket = socket;
        this.role = role;
        this.host = host;
        this.pairMode = pairMode;
        this.pairToken = pairToken == null ? "" : pairToken;
        this.keyPair = LanCrypto.generateKeyPair();
        this.input = new BufferedInputStream(socket.getInputStream());
        this.output = socket.getOutputStream();
        socket.setTcpNoDelay(true);
    }

    void start() {
        try {
            writeLine(helloFrame().toString());
        } catch (Exception error) {
            close("Falha ao enviar apresentação: " + error.getMessage());
            return;
        }
        Thread reader = new Thread(this::readLoop, "pad2ps-lan-session");
        reader.setDaemon(true);
        reader.start();
    }

    /* ---------------- helpers ---------------- */

    static JSONObject event(String type) {
        JSONObject object = new JSONObject();
        try {
            object.put("type", type);
        } catch (Exception ignored) {
        }
        return object;
    }

    static JSONObject event(String type, String key, Object value) {
        JSONObject object = event(type);
        try {
            object.put(key, value == null ? JSONObject.NULL : value);
        } catch (Exception ignored) {
        }
        return object;
    }

    static JSONObject event(String type, String k1, Object v1, String k2, Object v2) {
        JSONObject object = event(type, k1, v1);
        try {
            object.put(k2, v2 == null ? JSONObject.NULL : v2);
        } catch (Exception ignored) {
        }
        return object;
    }

    private JSONObject helloFrame() throws Exception {
        JSONObject identity = host.identity();
        JSONObject frame = new JSONObject();
        frame.put("t", "hello");
        frame.put("app", APP_TAG);
        frame.put("v", PROTOCOL_VERSION);
        frame.put("role", role);
        frame.put("id", identity.optString("id"));
        frame.put("name", identity.optString("name"));
        frame.put("deviceType", identity.optString("deviceType", "mobile"));
        frame.put("kind", identity.optString("kind", "phone"));
        frame.put("os", identity.optString("os"));
        frame.put("port", identity.optInt("port"));
        frame.put("fingerprint", identity.optString("fingerprint"));
        frame.put("battery", identity.opt("battery"));
        frame.put("charging", identity.optBoolean("charging"));
        frame.put("mode", pairMode ? "pair" : "trusted");
        frame.put("pub", android.util.Base64.encodeToString(
                LanCrypto.publicKeyRaw(keyPair.getPublic()), android.util.Base64.NO_WRAP));
        return frame;
    }

    JSONObject remoteDevice() {
        JSONObject device = new JSONObject();
        try {
            JSONObject source = remote == null ? new JSONObject() : remote;
            device.put("id", source.optString("id"));
            device.put("name", source.optString("name", "Dispositivo"));
            device.put("deviceType", source.optString("deviceType", "pc"));
            device.put("kind", source.optString("kind", "desktop"));
            device.put("os", source.optString("os"));
            device.put("ip", socket.getInetAddress() == null ? "" : socket.getInetAddress().getHostAddress());
            device.put("port", source.optInt("port"));
            device.put("fingerprint", source.optString("fingerprint"));
            // O código de 6 dígitos só existe depois do handshake da sessão.
            device.put("pin", pairCode);
            device.put("battery", source.opt("battery"));
            device.put("charging", source.optBoolean("charging"));
            device.put("paired", ready);
            device.put("online", true);
        } catch (Exception ignored) {
        }
        return device;
    }

    String remoteId() {
        return remote == null ? "" : remote.optString("id");
    }

    boolean isReady() {
        return ready && !closed.get();
    }

    boolean isClosed() {
        return closed.get();
    }

    boolean hasPendingPair() {
        return pendingPair;
    }

    /* ---------------- framing ---------------- */

    private void writeLine(String line) throws IOException {
        synchronized (writeLock) {
            output.write((line + "\n").getBytes(StandardCharsets.UTF_8));
            output.flush();
        }
    }

    private String readLine() throws IOException {
        ByteArrayOutputStream buffer = new ByteArrayOutputStream(256);
        int value;
        while ((value = input.read()) != -1) {
            if (value == '\n') return buffer.toString("UTF-8");
            buffer.write(value);
            if (buffer.size() > MAX_FRAME) throw new IOException("Quadro acima do limite");
        }
        if (buffer.size() > 0) return buffer.toString("UTF-8");
        return null;
    }

    private void sendPlain(JSONObject frame) throws IOException {
        writeLine(frame.toString());
    }

    void send(JSONObject message) throws Exception {
        if (!ready || key == null) throw new IllegalStateException("Sessão não autenticada");
        writeLine(LanCrypto.seal(key, message).toString());
    }

    private void readLoop() {
        try {
            socket.setSoTimeout(0);
            String line;
            while ((line = readLine()) != null) {
                if (line.trim().isEmpty()) continue;
                JSONObject frame = new JSONObject(line);
                if (frame.optInt("enc", 0) == 1) {
                    if (key == null) {
                        close("Quadro cifrado antes do handshake");
                        return;
                    }
                    handleMessage(LanCrypto.open(key, frame));
                } else {
                    handleHandshake(frame);
                }
                if (closed.get()) return;
            }
            close(null);
        } catch (Exception error) {
            close(error.getMessage() == null ? "Conexão encerrada" : error.getMessage());
        }
    }

    /* ---------------- handshake ---------------- */

    private void handleHandshake(JSONObject frame) throws Exception {
        String type = frame.optString("t");
        switch (type) {
            case "hello": {
                if (remote != null) return;
                if (!APP_TAG.equals(frame.optString("app")) || frame.optInt("v") != PROTOCOL_VERSION) {
                    close("Versão de protocolo incompatível");
                    return;
                }
                remote = frame;
                if (host.identity().optString("id").equals(remote.optString("id"))) {
                    close("Conexão com o próprio dispositivo");
                    return;
                }
                if ("pair".equals(frame.optString("mode"))) pairMode = true;
                computeKeys(frame.optString("pub"));
                afterHello();
                break;
            }
            case "auth": {
                if (!"responder".equals(role) || remote == null) return;
                JSONObject paired = host.pairedRecord(remote.optString("id"));
                if (paired == null) {
                    sendPlain(event("pair:required", "reason", "Dispositivo não pareado"));
                    pendingPair = true;
                    host.emit(event("pairing:incoming", "device", remoteDeviceWithoutPaired()));
                    return;
                }
                String expected = LanCrypto.proof(paired.optString("pairKey"), transcript);
                if (!LanCrypto.safeEquals(expected, frame.optString("proof"))) {
                    sendPlain(event("auth:failed", "reason", "Prova de chave inválida"));
                    close("Autenticação falhou");
                    return;
                }
                host.touchPaired(remote.optString("id"), socket.getInetAddress().getHostAddress());
                markReady();
                sendPlain(event("ready", "device", publicInfo()));
                break;
            }
            case "auth:failed":
                close(frame.optString("reason", "Autenticação recusada"));
                break;
            case "pair_request": {
                if (!"responder".equals(role) || remote == null || !pairMode) return;
                String token = frame.optString("token");
                boolean auto = !pairToken.isEmpty() && !token.isEmpty()
                        && LanCrypto.safeEquals(pairToken, token);
                JSONObject ack = new JSONObject();
                ack.put("t", "pair_request_ack");
                ack.put("autoAccept", auto);
                sendPlain(ack);
                enterPairing(auto);
                break;
            }
            case "pair_request_ack": {
                if (!"initiator".equals(role) || !pairRequested) return;
                enterPairing(frame.optBoolean("autoAccept") && !pairToken.isEmpty());
                break;
            }
            case "pair:accept": {
                if (remote == null || !pendingPair) return;
                String expected = LanCrypto.pairAcceptMac(transcript);
                if (!LanCrypto.safeEquals(expected, frame.optString("mac"))) {
                    close("Confirmação de pareamento inválida");
                    return;
                }
                pairRemoteAccepted = true;
                maybeFinishPairing();
                break;
            }
            case "pair:reply": {
                if (remote == null) return;
                if (!frame.optBoolean("accepted")) {
                    close(frame.optString("reason", "Pareamento recusado"));
                    return;
                }
                if (!"initiator".equals(role)) return;
                if (!pairLocalAccepted) {
                    close("O outro dispositivo confirmou um código que não foi aceito aqui");
                    return;
                }
                String pairKey = frame.optString("pairKey");
                if (!pairKey.matches("^[0-9a-f]{64}$")) {
                    close("Chave de pareamento inválida recebida");
                    return;
                }
                host.savePaired(remote, pairKey);
                markReady();
                break;
            }
            case "ready":
                if (!ready) markReady();
                break;
            case "pair:required":
                close(frame.optString("reason", "Pareamento necessário"));
                break;
            default:
                break;
        }
    }

    private JSONObject remoteDeviceWithoutPaired() {
        JSONObject device = remoteDevice();
        try {
            device.put("paired", false);
        } catch (Exception ignored) {
        }
        return device;
    }

    private void computeKeys(String peerPublicKeyBase64) throws Exception {
        byte[] peerPublicKey = android.util.Base64.decode(peerPublicKeyBase64, android.util.Base64.NO_WRAP);
        byte[] myPublicKey = LanCrypto.publicKeyRaw(keyPair.getPublic());
        byte[] shared = LanCrypto.computeShared(keyPair.getPrivate(), peerPublicKey);

        byte[] initiatorPub = "initiator".equals(role) ? myPublicKey : peerPublicKey;
        byte[] responderPub = "initiator".equals(role) ? peerPublicKey : myPublicKey;
        key = LanCrypto.deriveTrafficKey(shared, initiatorPub, responderPub);
        String initiatorId = "initiator".equals(role)
                ? host.identity().optString("id") : remote.optString("id");
        String responderId = "initiator".equals(role)
                ? remote.optString("id") : host.identity().optString("id");
        transcript = LanCrypto.transcript(initiatorPub, responderPub, initiatorId, responderId);
    }

    private void afterHello() throws Exception {
        if (pairMode) {
            // Iniciador pede o pareamento; o código só é derivado no pair_request_ack.
            if ("initiator".equals(role)) requestPairing();
            return;
        }
        if (!"initiator".equals(role)) return;
        JSONObject paired = host.pairedRecord(remote.optString("id"));
        if (paired == null) {
            close("Dispositivo não pareado. Solicite o pareamento pela rede local.");
            return;
        }
        sendPlain(event("auth", "proof", LanCrypto.proof(paired.optString("pairKey"), transcript)));
    }

    /** Solicita o pareamento pela conexão TCP já aberta. */
    private void requestPairing() throws Exception {
        pairRequested = true;
        JSONObject request = new JSONObject();
        request.put("t", "pair_request");
        request.put("token", pairToken);
        sendPlain(request);
    }

    /**
     * Deriva o código SAS do transcript e abre a confirmação nos dois aparelhos.
     * `auto` confirma automaticamente quando o token do QR Code confere.
     */
    private void enterPairing(boolean auto) throws Exception {
        pendingPair = true;
        pairCode = LanCrypto.pairingCode(transcript);
        host.onPairingPending(this, pairCode);
        if (auto) {
            pairLocalAccepted = true;
            JSONObject accept = new JSONObject();
            accept.put("t", "pair:accept");
            accept.put("mac", LanCrypto.pairAcceptMac(transcript));
            sendPlain(accept);
            maybeFinishPairing();
        }
    }

    /** Confirma o código exibido; a conclusão depende da confirmação dos dois lados. */
    private void maybeFinishPairing() throws Exception {
        if (!pairLocalAccepted || !pairRemoteAccepted) return;
        if (!"responder".equals(role) || ready) return;
        String pairKey = LanCrypto.randomHex(32);
        host.savePaired(remote, pairKey);
        JSONObject reply = new JSONObject();
        reply.put("t", "pair:reply");
        reply.put("accepted", true);
        reply.put("pairKey", pairKey);
        reply.put("device", publicInfo());
        sendPlain(reply);
        markReady();
    }

    private JSONObject publicInfo() {
        JSONObject identity = host.identity();
        JSONObject info = new JSONObject();
        try {
            info.put("id", identity.optString("id"));
            info.put("name", identity.optString("name"));
            info.put("deviceType", identity.optString("deviceType", "mobile"));
            info.put("kind", identity.optString("kind", "phone"));
            info.put("os", identity.optString("os"));
            info.put("port", identity.optInt("port"));
            info.put("fingerprint", identity.optString("fingerprint"));
            info.put("battery", identity.opt("battery"));
            info.put("charging", identity.optBoolean("charging"));
            info.put("paired", true);
        } catch (Exception ignored) {
        }
        return info;
    }

    private void markReady() {
        if (ready) return;
        ready = true;
        pendingPair = false;
        host.onSessionReady(this);
    }

    /** Usuário confirma o código exibido (ambos os papéis usam o mesmo fluxo). */
    JSONObject acceptPairing() throws Exception {
        if (!pendingPair || remote == null) {
            throw new IllegalStateException("Nenhuma solicitação pendente");
        }
        if (!pairLocalAccepted) {
            pairLocalAccepted = true;
            JSONObject accept = new JSONObject();
            accept.put("t", "pair:accept");
            accept.put("mac", LanCrypto.pairAcceptMac(transcript));
            sendPlain(accept);
        }
        maybeFinishPairing();
        return remoteDevice();
    }

    void rejectPairing(String reason) {
        if (pendingPair) {
            try {
                sendPlain(event2("pair:reply", "accepted", false, "reason", reason));
            } catch (Exception ignored) {
            }
        }
        close(reason);
    }

    /* ---------------- messages ---------------- */

    private void handleMessage(JSONObject message) {
        String type = message.optString("t");
        switch (type) {
            case "ping": {
                JSONObject pong = new JSONObject();
                try {
                    pong.put("t", "pong");
                    pong.put("id", message.optString("id"));
                } catch (Exception ignored) {
                }
                try {
                    send(pong);
                } catch (Exception ignored) {
                }
                break;
            }
            case "pong": {
                CountDownLatch latch = pings.remove(message.optString("id"));
                if (latch != null) latch.countDown();
                break;
            }
            case "clipboard":
                host.emit(event("clipboard", "text", message.optString("text")));
                break;
            case "url":
                host.emit(event("url", "url", message.optString("url")));
                break;
            case "alarm":
                host.emit(event2("alarm", "device", remoteDevice(), "durationMs",
                        message.optLong("durationMs", 20000)));
                break;
            case "alarm:stop":
                host.emit(event("alarm:stop"));
                break;
            case "ack": {
                String ackId = message.optString("id");
                CountDownLatch latch = acks.remove(ackId);
                if (latch != null) {
                    ackResults.put(ackId, message);
                    latch.countDown();
                }
                break;
            }
            case "module:state":
                host.onModulesReceived(message.optJSONObject("modules"));
                break;
            case "commands:list":
                host.onCommandsReceived(message.optJSONArray("commands"));
                break;
            case "input":
            case "shortcut":
            case "media":
            case "command":
            case "sms":
            case "slide":
            case "task:list":
            case "task:kill":
            case "power:info":
            case "power:wol":
            case "power:session":
            case "finder:torch":
            case "finder:alert":
            case "audio:mixer":
            case "audio:stream":
            case "rich:action":
                host.onRemoteAction(this, type, message);
                break;
            case "specs:request":
                host.onSpecsRequested(this);
                break;
            case "specs": {
                JSONObject specs = message.optJSONObject("specs");
                if (specs == null) return;
                JSONObject event = event2("specs", "scope", "remote", "deviceId", remoteId());
                try {
                    event.put("specs", specs);
                } catch (Exception ignored) {
                }
                host.emit(event);
                break;
            }
            case "filedownload":
                host.onFileDownloadRequested(this, message.optString("path"));
                break;
            case "file:offer":
                onFileOffer(message);
                break;
            case "file:accept": {
                Outgoing entry = outgoing.get(message.optString("transferId"));
                if (entry != null) entry.accepted.countDown();
                break;
            }
            case "file:reject": {
                Outgoing entry = outgoing.get(message.optString("transferId"));
                if (entry != null) {
                    entry.failure.set(message.optString("reason", "Recusado"));
                    entry.accepted.countDown();
                }
                break;
            }
            case "file:chunk":
                onFileChunk(message);
                break;
            case "file:end":
                onFileEnd(message);
                break;
            case "file:cancel":
                onFileCancel(message);
                break;
            default:
                host.emit(event("log", "message", "Mensagem desconhecida: " + type));
                break;
        }
    }

    /* ---------------- files ---------------- */

    /** Envia uma ação e aguarda o ACK do módulo no outro dispositivo. */
    JSONObject sendAction(String type, String module, JSONObject fields, long timeoutMs)
            throws Exception {
        if (!ready) throw new IOException("Sessão ainda não autenticada");
        String id = "a-" + System.currentTimeMillis() + "-" + LanCrypto.randomHex(3);
        CountDownLatch latch = new CountDownLatch(1);
        acks.put(id, latch);
        JSONObject frame = fields == null ? new JSONObject() : new JSONObject(fields.toString());
        frame.put("t", type);
        frame.put("id", id);
        frame.put("module", module == null ? "" : module);
        send(frame);
        boolean received = latch.await(timeoutMs, TimeUnit.MILLISECONDS);
        acks.remove(id);
        JSONObject ack = ackResults.remove(id);
        if (!received || ack == null) {
            throw new IOException("Tempo esgotado aguardando confirmação do módulo remoto");
        }
        return ack;
    }

    /** Responde a uma ação recebida (ACK do módulo que executou). */
    void sendAck(String id, String module, String action, boolean ok, JSONObject result, String error) {
        if (id == null || id.isEmpty() || !ready) return;
        JSONObject frame = new JSONObject();
        try {
            frame.put("t", "ack");
            frame.put("id", id);
            frame.put("module", module == null ? "" : module);
            frame.put("action", action == null ? "" : action);
            frame.put("ok", ok);
            frame.put("result", result == null ? JSONObject.NULL : result);
            frame.put("error", error == null ? "" : error);
            send(frame);
        } catch (Exception ignored) {
        }
    }

    private void onFileOffer(JSONObject message) {
        String transferId = message.optString("transferId");
        if (transferId.isEmpty()) return;
        if (!host.allowIncomingFiles()) {
            try {
                send(event2("file:reject", "transferId", transferId, "reason", "Recebimento desativado"));
            } catch (Exception ignored) {
            }
            return;
        }
        try {
            IncomingTarget target = host.openIncoming(message.optString("name", "arquivo"));
            Incoming entry = new Incoming(transferId, target.path, target, message.optLong("size", 0));
            incoming.put(transferId, entry);
            send(event("file:accept", "transferId", transferId));
            JSONObject started = event("file:progress", "transferId", transferId);
            started.put("direction", "received");
            started.put("name", entry.name);
            started.put("transferred", 0);
            started.put("total", entry.size);
            host.emit(started);
        } catch (Exception error) {
            try {
                send(event2("file:reject", "transferId", transferId, "reason", error.getMessage()));
            } catch (Exception ignored) {
            }
        }
    }

    private void onFileChunk(JSONObject message) {
        Incoming entry = incoming.get(message.optString("transferId"));
        if (entry == null) return;
        try {
            byte[] chunk = android.util.Base64.decode(message.optString("data"), android.util.Base64.NO_WRAP);
            entry.digest.update(chunk);
            entry.target.stream.write(chunk);
            entry.received += chunk.length;
            JSONObject progress = event("file:progress", "transferId", entry.transferId);
            progress.put("direction", "received");
            progress.put("name", entry.name);
            progress.put("transferred", entry.received);
            progress.put("total", entry.size);
            host.emit(progress);
        } catch (Exception error) {
            host.emit(event("log", "message", "Falha ao gravar arquivo: " + error.getMessage()));
        }
    }

    private void onFileEnd(JSONObject message) {
        Incoming entry = incoming.remove(message.optString("transferId"));
        if (entry == null) return;
        try {
            entry.target.stream.flush();
            entry.target.stream.close();
        } catch (Exception ignored) {
        }
        String expected = message.optString("sha256");
        String digest = LanCrypto.toHex(entry.digest.digest());
        if (!expected.isEmpty() && !expected.equals(digest)) {
            entry.target.cleanup();
            host.emit(event("log", "message", "Arquivo " + entry.name + " corrompido (hash divergente)"));
            return;
        }
        JSONObject received = event("file:received", "name", entry.name);
        try {
            received.put("path", entry.target.path);
            received.put("size", entry.received);
        } catch (Exception ignored) {
        }
        host.emit(received);
    }

    private void onFileCancel(JSONObject message) {
        Incoming entry = incoming.remove(message.optString("transferId"));
        if (entry == null) return;
        entry.target.cleanup();
    }

    /** Envia um arquivo por stream com progresso real. Bloqueante (chamar em thread de fundo). */
    String sendFile(File file, String displayName) throws Exception {
        String transferId = "a-" + System.currentTimeMillis() + "-" + LanCrypto.randomHex(3);
        String name = displayName == null || displayName.isEmpty() ? file.getName() : displayName;
        long size = file.length();
        Outgoing entry = new Outgoing(transferId, file, name, size);
        outgoing.put(transferId, entry);

        JSONObject offer = new JSONObject();
        offer.put("t", "file:offer");
        offer.put("transferId", transferId);
        offer.put("name", name);
        offer.put("size", size);
        send(offer);
        JSONObject starting = event("file:progress", "transferId", transferId);
        starting.put("direction", "sent");
        starting.put("name", name);
        starting.put("transferred", 0);
        starting.put("total", size);
        host.emit(starting);

        if (!entry.accepted.await(30, TimeUnit.SECONDS)) {
            outgoing.remove(transferId);
            throw new IOException("Destinatário não respondeu ao arquivo");
        }
        if (entry.failure.get() != null) {
            outgoing.remove(transferId);
            throw new IOException(entry.failure.get());
        }

        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        long sent = 0;
        try (FileInputStream stream = new FileInputStream(file)) {
            byte[] buffer = new byte[CHUNK_SIZE];
            int read;
            int sequence = 0;
            while ((read = stream.read(buffer)) > 0) {
                byte[] chunk = Arrays.copyOfRange(buffer, 0, read);
                digest.update(chunk);
                JSONObject frame = new JSONObject();
                frame.put("t", "file:chunk");
                frame.put("transferId", transferId);
                frame.put("seq", sequence++);
                frame.put("data", android.util.Base64.encodeToString(chunk, android.util.Base64.NO_WRAP));
                send(frame);
                sent += read;
                JSONObject progress = event("file:progress", "transferId", transferId);
                progress.put("direction", "sent");
                progress.put("name", name);
                progress.put("transferred", sent);
                progress.put("total", size);
                host.emit(progress);
            }
        } catch (Exception error) {
            outgoing.remove(transferId);
            try {
                send(event2("file:cancel", "transferId", transferId, "reason", error.getMessage()));
            } catch (Exception ignored) {
            }
            throw error;
        }

        JSONObject end = new JSONObject();
        end.put("t", "file:end");
        end.put("transferId", transferId);
        end.put("size", size);
        end.put("sha256", LanCrypto.toHex(digest.digest()));
        send(end);
        outgoing.remove(transferId);
        return transferId;
    }

    /* ---------------- ping ---------------- */

    long ping(long timeoutMs) throws Exception {
        String id = "p-" + System.currentTimeMillis() + "-" + LanCrypto.randomHex(3);
        CountDownLatch latch = new CountDownLatch(1);
        pings.put(id, latch);
        long started = System.currentTimeMillis();
        JSONObject frame = new JSONObject();
        frame.put("t", "ping");
        frame.put("id", id);
        frame.put("ts", started);
        send(frame);
        if (!latch.await(timeoutMs, TimeUnit.MILLISECONDS)) {
            pings.remove(id);
            throw new IOException("Tempo esgotado aguardando ping");
        }
        return System.currentTimeMillis() - started;
    }

    void close(String reason) {
        if (!closed.compareAndSet(false, true)) return;
        try {
            socket.close();
        } catch (Exception ignored) {
        }
        for (Incoming entry : incoming.values()) {
            entry.target.cleanup();
        }
        incoming.clear();
        for (Map.Entry<String, CountDownLatch> entry : pings.entrySet()) {
            entry.getValue().countDown();
        }
        pings.clear();
        if (reason != null && !reason.isEmpty()) {
            host.emit(event("log", "message", String.format(Locale.US, "Conexão encerrada: %s", reason)));
        }
        host.onSessionClosed(this);
    }

    private static JSONObject event2(String type, String k1, Object v1, String k2, Object v2) {
        return event(type, k1, v1, k2, v2);
    }
}
