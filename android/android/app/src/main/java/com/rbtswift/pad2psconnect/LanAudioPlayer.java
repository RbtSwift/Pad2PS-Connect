package com.rbtswift.pad2psconnect;

import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioTrack;

import org.json.JSONObject;

import java.net.DatagramPacket;
import java.net.DatagramSocket;

/**
 * Recebe o PCM 16-bit enviado pelo Desktop (UDP) e reproduz em tempo real.
 *
 * Usado pelo módulo `wirelessAudioSink` (Fase 3): o PC captura o monitor do
 * PipeWire/PulseAudio e envia blocos de 20 ms/60 ms; o celular toca em um
 * AudioTrack com o buffer pedido e o áudio segue para fones Bluetooth.
 */
public final class LanAudioPlayer {

    private static final int MAX_PACKET = 8192;

    private static DatagramSocket socket;
    private static AudioTrack track;
    private static Thread thread;
    private static volatile boolean running;
    private static int port;
    private static int sampleRate = 48000;
    private static int channels = 2;
    private static long receivedBytes;

    private LanAudioPlayer() {
    }

    public static synchronized JSONObject start(int requestedPort, int rate, int channelCount, int bufferMs) {
        JSONObject result = new JSONObject();
        try {
            stopInternal();
            sampleRate = rate > 0 ? rate : 48000;
            channels = channelCount > 0 ? channelCount : 2;
            port = requestedPort > 0 ? requestedPort : 1717;
            int minBuffer = AudioTrack.getMinBufferSize(sampleRate,
                    channels == 1 ? AudioFormat.CHANNEL_OUT_MONO : AudioFormat.CHANNEL_OUT_STEREO,
                    AudioFormat.ENCODING_PCM_16BIT);
            int target = Math.max(minBuffer, sampleRate * channels * 2 * Math.max(20, bufferMs) / 1000);
            track = new AudioTrack.Builder()
                    .setAudioAttributes(new AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_MEDIA)
                            .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                            .build())
                    .setAudioFormat(new AudioFormat.Builder()
                            .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                            .setSampleRate(sampleRate)
                            .setChannelMask(channels == 1
                                    ? AudioFormat.CHANNEL_OUT_MONO
                                    : AudioFormat.CHANNEL_OUT_STEREO)
                            .build())
                    .setBufferSizeInBytes(target)
                    .setTransferMode(AudioTrack.MODE_STREAM)
                    .build();
            socket = new DatagramSocket(port);
            socket.setReceiveBufferSize(Math.max(65536, target));
            track.play();
            running = true;
            receivedBytes = 0;
            thread = new Thread(() -> {
                byte[] buffer = new byte[MAX_PACKET];
                while (running) {
                    try {
                        DatagramPacket packet = new DatagramPacket(buffer, buffer.length);
                        socket.receive(packet);
                        receivedBytes += packet.getLength();
                        if (track != null) track.write(packet.getData(), 0, packet.getLength());
                    } catch (Exception ignored) {
                        if (socket == null || socket.isClosed()) break;
                    }
                }
            }, "pad2ps-audio-player");
            thread.start();
            result.put("ok", true);
            result.put("port", port);
            result.put("sampleRate", sampleRate);
            result.put("channels", channels);
        } catch (Exception error) {
            try {
                result.put("ok", false);
                result.put("error",
                        error.getMessage() == null ? "audio_track_failed" : error.getMessage());
            } catch (Exception ignored) {
            }
        }
        return result;
    }

    public static synchronized JSONObject stop() {
        stopInternal();
        JSONObject result = new JSONObject();
        try {
            result.put("ok", true);
            result.put("receivedBytes", receivedBytes);
        } catch (Exception ignored) {
        }
        return result;
    }

    private static void stopInternal() {
        running = false;
        if (socket != null) {
            try {
                socket.close();
            } catch (Exception ignored) {
            }
            socket = null;
        }
        if (thread != null) {
            try {
                thread.join(300);
            } catch (Exception ignored) {
            }
            thread = null;
        }
        if (track != null) {
            try {
                track.pause();
                track.flush();
                track.release();
            } catch (Exception ignored) {
            }
            track = null;
        }
    }

    public static synchronized JSONObject status() {
        JSONObject result = new JSONObject();
        try {
            result.put("active", running);
            result.put("port", port);
            result.put("sampleRate", sampleRate);
            result.put("channels", channels);
            result.put("receivedBytes", receivedBytes);
        } catch (Exception ignored) {
        }
        return result;
    }
}
