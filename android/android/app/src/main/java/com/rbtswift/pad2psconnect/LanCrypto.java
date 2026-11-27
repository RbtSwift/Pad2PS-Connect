package com.rbtswift.pad2psconnect;

import android.util.Base64;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.math.BigInteger;
import java.nio.charset.StandardCharsets;
import java.security.KeyFactory;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.MessageDigest;
import java.security.PrivateKey;
import java.security.PublicKey;
import java.security.SecureRandom;
import java.security.interfaces.ECPrivateKey;
import java.security.interfaces.ECPublicKey;
import java.security.spec.ECGenParameterSpec;
import java.security.spec.ECParameterSpec;
import java.security.spec.ECPoint;
import java.security.spec.ECPublicKeySpec;
import java.util.Arrays;
import java.util.Locale;

import javax.crypto.Cipher;
import javax.crypto.KeyAgreement;
import javax.crypto.Mac;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

/**
 * Criptografia do Pad2PS Connect no Android.
 * Mesmo contrato do desktop (desktop/lan/crypto.cjs):
 * ECDH P-256 + HKDF-SHA256 -> AES-256-GCM, prova HMAC-SHA256 sobre o transcript.
 */
final class LanCrypto {
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final byte[] HKDF_INFO = "pad2ps-connect-v1".getBytes(StandardCharsets.UTF_8);

    private LanCrypto() {
    }

    static String randomHex(int bytes) {
        byte[] buffer = new byte[bytes];
        RANDOM.nextBytes(buffer);
        return toHex(buffer);
    }

    static String randomPin() {
        int value = 100000 + RANDOM.nextInt(900000);
        String text = String.valueOf(value);
        return text.substring(0, 3) + " " + text.substring(3);
    }

    static String normalizePin(String pin) {
        return pin == null ? "" : pin.replaceAll("\\D+", "");
    }

    static byte[] sha256(byte[] data) {
        try {
            return MessageDigest.getInstance("SHA-256").digest(data);
        } catch (Exception error) {
            throw new IllegalStateException(error);
        }
    }

    static String sha256Hex(byte[] data) {
        return toHex(sha256(data));
    }

    static String fingerprint(String secretHex) {
        return sha256Hex(hexToBytes(secretHex)).substring(0, 40);
    }

    static byte[] hexToBytes(String hex) {
        if (hex == null || hex.isEmpty()) return new byte[0];
        int length = hex.length();
        byte[] out = new byte[length / 2];
        for (int i = 0; i < out.length; i++) {
            out[i] = (byte) ((Character.digit(hex.charAt(i * 2), 16) << 4)
                    + Character.digit(hex.charAt(i * 2 + 1), 16));
        }
        return out;
    }

    static String toHex(byte[] data) {
        StringBuilder builder = new StringBuilder(data.length * 2);
        for (byte value : data) {
            builder.append(String.format("%02x", value & 0xff));
        }
        return builder.toString();
    }

    static KeyPair generateKeyPair() throws Exception {
        KeyPairGenerator generator = KeyPairGenerator.getInstance("EC");
        generator.initialize(new ECGenParameterSpec("secp256r1"), RANDOM);
        return generator.generateKeyPair();
    }

    static byte[] publicKeyRaw(PublicKey publicKey) {
        ECPublicKey ec = (ECPublicKey) publicKey;
        byte[] x = fixedLength(ec.getW().getAffineX().toByteArray(), 32);
        byte[] y = fixedLength(ec.getW().getAffineY().toByteArray(), 32);
        byte[] raw = new byte[65];
        raw[0] = 4;
        System.arraycopy(x, 0, raw, 1, 32);
        System.arraycopy(y, 0, raw, 33, 32);
        return raw;
    }

    private static byte[] fixedLength(byte[] value, int length) {
        byte[] out = new byte[length];
        if (value.length == length + 1 && value[0] == 0) {
            System.arraycopy(value, 1, out, 0, length);
        } else if (value.length <= length) {
            System.arraycopy(value, 0, out, length - value.length, value.length);
        } else {
            System.arraycopy(value, value.length - length, out, 0, length);
        }
        return out;
    }

    static byte[] computeShared(PrivateKey privateKey, byte[] peerRaw) throws Exception {
        if (peerRaw == null || peerRaw.length != 65 || peerRaw[0] != 4) {
            throw new IllegalArgumentException("Chave pública do par inválida");
        }
        ECPrivateKey ecPrivate = (ECPrivateKey) privateKey;
        ECParameterSpec params = ecPrivate.getParams();
        BigInteger x = new BigInteger(1, Arrays.copyOfRange(peerRaw, 1, 33));
        BigInteger y = new BigInteger(1, Arrays.copyOfRange(peerRaw, 33, 65));
        ECPublicKeySpec keySpec = new ECPublicKeySpec(new ECPoint(x, y), params);
        PublicKey peerKey = KeyFactory.getInstance("EC").generatePublic(keySpec);
        KeyAgreement agreement = KeyAgreement.getInstance("ECDH");
        agreement.init(privateKey);
        agreement.doPhase(peerKey, true);
        return agreement.generateSecret();
    }

    static byte[] hkdf(byte[] ikm, byte[] salt, byte[] info, int length) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(salt.length == 0 ? new byte[32] : salt, "HmacSHA256"));
        byte[] prk = mac.doFinal(ikm);
        mac.init(new SecretKeySpec(prk, "HmacSHA256"));
        byte[] okm = new byte[length];
        byte[] block = new byte[0];
        int position = 0;
        int counter = 1;
        while (position < length) {
            mac.update(block);
            mac.update(info);
            mac.update((byte) counter);
            block = mac.doFinal();
            int copy = Math.min(block.length, length - position);
            System.arraycopy(block, 0, okm, position, copy);
            position += copy;
            counter++;
        }
        return okm;
    }

    /** Salt com ordem canônica iniciador -> respondedor (idêntica ao desktop). */
    static byte[] deriveTrafficKey(byte[] shared, byte[] initiatorPublicKey, byte[] responderPublicKey)
            throws Exception {
        byte[] salt = sha256(concat(initiatorPublicKey, responderPublicKey));
        return hkdf(shared, salt, HKDF_INFO, 32);
    }

    static byte[] transcript(byte[] initiatorPub, byte[] responderPub, String initiatorId, String responderId) {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        out.write(initiatorPub, 0, initiatorPub.length);
        out.write(responderPub, 0, responderPub.length);
        byte[] initiatorBytes = initiatorId.getBytes(StandardCharsets.UTF_8);
        byte[] responderBytes = responderId.getBytes(StandardCharsets.UTF_8);
        out.write(initiatorBytes, 0, initiatorBytes.length);
        out.write(responderBytes, 0, responderBytes.length);
        return sha256(out.toByteArray());
    }

    /** Código SAS de 6 dígitos derivado do transcript (idêntico ao desktop). */
    static String pairingCode(byte[] transcript) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(transcript, "HmacSHA256"));
            byte[] digest = mac.doFinal("pad2ps-connect-sas-v1".getBytes(StandardCharsets.UTF_8));
            long value = (((long) (digest[0] & 0xff) << 24)
                    | ((long) (digest[1] & 0xff) << 16)
                    | ((long) (digest[2] & 0xff) << 8)
                    | (long) (digest[3] & 0xff)) % 1_000_000L;
            String digits = String.format(Locale.US, "%06d", value);
            return digits.substring(0, 3) + " " + digits.substring(3);
        } catch (Exception error) {
            throw new IllegalStateException(error);
        }
    }

    /** MAC da confirmação do código exibido nos dois aparelhos. */
    static String pairAcceptMac(byte[] transcript) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(transcript, "HmacSHA256"));
            return toHex(mac.doFinal("pad2ps-pair-accept".getBytes(StandardCharsets.UTF_8)));
        } catch (Exception error) {
            throw new IllegalStateException(error);
        }
    }

    static String proof(String pairKeyHex, byte[] transcript) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(hexToBytes(pairKeyHex), "HmacSHA256"));
            return toHex(mac.doFinal(transcript));
        } catch (Exception error) {
            throw new IllegalStateException(error);
        }
    }

    static boolean safeEquals(String a, String b) {
        if (a == null || b == null) return false;
        byte[] left = a.getBytes(StandardCharsets.UTF_8);
        byte[] right = b.getBytes(StandardCharsets.UTF_8);
        if (left.length == 0 || left.length != right.length) return false;
        int result = 0;
        for (int i = 0; i < left.length; i++) {
            result |= left[i] ^ right[i];
        }
        return result == 0;
    }

    static JSONObject seal(byte[] key, JSONObject payload) throws Exception {
        byte[] iv = new byte[12];
        RANDOM.nextBytes(iv);
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE, new SecretKeySpec(key, "AES"), new GCMParameterSpec(128, iv));
        byte[] ciphertext = cipher.doFinal(payload.toString().getBytes(StandardCharsets.UTF_8));
        JSONObject frame = new JSONObject();
        frame.put("enc", 1);
        frame.put("iv", Base64.encodeToString(iv, Base64.NO_WRAP));
        frame.put("data", Base64.encodeToString(ciphertext, Base64.NO_WRAP));
        return frame;
    }

    static JSONObject open(byte[] key, JSONObject frame) throws Exception {
        byte[] iv = Base64.decode(frame.getString("iv"), Base64.NO_WRAP);
        byte[] payload = Base64.decode(frame.getString("data"), Base64.NO_WRAP);
        if (iv.length != 12 || payload.length <= 16) {
            throw new IllegalArgumentException("Quadro cifrado inválido");
        }
        byte[] ciphertext = Arrays.copyOfRange(payload, 0, payload.length - 16);
        byte[] tag = Arrays.copyOfRange(payload, payload.length - 16, payload.length);
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.DECRYPT_MODE, new SecretKeySpec(key, "AES"), new GCMParameterSpec(128, tag));
        return new JSONObject(new String(cipher.doFinal(ciphertext), StandardCharsets.UTF_8));
    }

    private static byte[] concat(byte[] first, byte[] second) {
        byte[] out = new byte[first.length + second.length];
        System.arraycopy(first, 0, out, 0, first.length);
        System.arraycopy(second, 0, out, first.length, second.length);
        return out;
    }
}
