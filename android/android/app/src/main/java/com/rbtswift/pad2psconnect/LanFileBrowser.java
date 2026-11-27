package com.rbtswift.pad2psconnect;

import android.os.Environment;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;

/**
 * Navegador de arquivos remoto do Android (Fase 3).
 *
 * Expõe apenas pastas públicas autorizadas (Download, DCIM, Documents, Music)
 * e a pasta privada do app. Sempre resolve o caminho canônico e valida que ele
 * permanece dentro de uma raiz permitida, impedindo traversal.
 */
public final class LanFileBrowser {

    private LanFileBrowser() {
    }

    private static final String[][] PUBLIC_DIRS = {
            {"downloads", Environment.DIRECTORY_DOWNLOADS},
            {"dcim", Environment.DIRECTORY_DCIM},
            {"documents", Environment.DIRECTORY_DOCUMENTS},
            {"music", Environment.DIRECTORY_MUSIC},
            {"pictures", Environment.DIRECTORY_PICTURES},
    };

    public static boolean hasAccess() {
        return Environment.isExternalStorageManager();
    }

    public static JSONObject status() {
        JSONObject result = new JSONObject();
        try {
            result.put("granted", hasAccess());
            result.put("sdk", android.os.Build.VERSION.SDK_INT);
            result.put("hint", hasAccess()
                    ? "Acesso amplo a arquivos concedido."
                    : "Conceda “Acesso a todos os arquivos” para navegar pelas pastas públicas do celular.");
        } catch (Exception ignored) {
        }
        return result;
    }

    private static List<File> allowedRoots() {
        List<File> roots = new ArrayList<>();
        for (String[] entry : PUBLIC_DIRS) {
            File dir = Environment.getExternalStoragePublicDirectory(entry[1]);
            if (dir != null) roots.add(dir);
        }
        return roots;
    }

    public static JSONArray rootsArray() {
        JSONArray array = new JSONArray();
        for (String[] entry : PUBLIC_DIRS) {
            File dir = Environment.getExternalStoragePublicDirectory(entry[1]);
            if (dir == null) continue;
            JSONObject item = new JSONObject();
            try {
                item.put("id", entry[0]);
                item.put("label", dir.getName());
                item.put("path", dir.getAbsolutePath());
                array.put(item);
            } catch (Exception ignored) {
            }
        }
        return array;
    }

    static File resolve(String path) throws Exception {
        String raw = path == null ? "" : path.trim();
        if (raw.isEmpty()) {
            List<File> roots = allowedRoots();
            if (roots.isEmpty()) throw new Exception("sem_raizes");
            return roots.get(0);
        }
        File candidate = new File(raw);
        String canonical = candidate.getCanonicalPath();
        for (File root : allowedRoots()) {
            String rootPath = root.getCanonicalPath();
            if (canonical.equals(rootPath) || canonical.startsWith(rootPath + File.separator)) {
                return new File(canonical);
            }
        }
        throw new Exception("fora_da_raiz");
    }

    private static String kindOf(String name, boolean dir) {
        if (dir) return "folder";
        String lower = name.toLowerCase(Locale.US);
        if (lower.matches(".*\\.(png|jpe?g|gif|webp|bmp|heic|avif)$")) return "image";
        if (lower.matches(".*\\.(mp4|mkv|mov|avi|webm|3gp)$")) return "video";
        if (lower.matches(".*\\.(mp3|wav|flac|ogg|m4a|aac|opus)$")) return "audio";
        if (lower.matches(".*\\.(zip|tar|gz|xz|7z|rar|apk|iso)$")) return "archive";
        if (lower.matches(".*\\.(pdf|docx?|xlsx?|pptx?|txt|md|csv)$")) return "document";
        return "file";
    }

    public static JSONObject list(String path) throws Exception {
        File target = resolve(path);
        if (!target.isDirectory()) throw new Exception("nao_e_diretorio");
        File[] children = target.listFiles();
        if (children == null) children = new File[0];
        Arrays.sort(children, Comparator
                .comparing(File::isDirectory).reversed()
                .thenComparing(file -> file.getName().toLowerCase(Locale.US)));
        JSONArray entries = new JSONArray();
        for (File child : children.length > 800 ? Arrays.copyOf(children, 800) : children) {
            JSONObject item = new JSONObject();
            try {
                item.put("name", child.getName());
                item.put("path", child.getAbsolutePath());
                item.put("type", child.isDirectory() ? "dir" : "file");
                item.put("kind", kindOf(child.getName(), child.isDirectory()));
                item.put("size", child.isDirectory() ? 0 : child.length());
                item.put("modifiedAt", child.lastModified());
                entries.put(item);
            } catch (Exception ignored) {
            }
        }
        JSONObject result = new JSONObject();
        result.put("path", target.getAbsolutePath());
        result.put("parent", target.getAbsolutePath().equals(rootFor(target))
                ? JSONObject.NULL : target.getParent());
        result.put("roots", rootsArray());
        result.put("entries", entries);
        result.put("storageGranted", hasAccess());
        return result;
    }

    private static String rootFor(File target) {
        for (File root : allowedRoots()) {
            if (target.getAbsolutePath().equals(root.getAbsolutePath())) return root.getAbsolutePath();
        }
        return "";
    }

    public static JSONObject mkdir(String dir, String name) throws Exception {
        File parent = resolve(dir);
        String clean = name == null ? "" : name.trim();
        if (clean.isEmpty() || clean.contains("/") || clean.equals(".") || clean.equals("..")) {
            throw new Exception("nome_invalido");
        }
        File target = new File(parent, clean);
        if (!target.mkdir()) throw new Exception("nao_foi_possivel_criar");
        JSONObject result = new JSONObject();
        result.put("path", target.getAbsolutePath());
        return result;
    }

    public static JSONObject rename(String path, String name) throws Exception {
        File source = resolve(path);
        String clean = name == null ? "" : name.trim();
        if (clean.isEmpty() || clean.contains("/") || clean.equals(".") || clean.equals("..")) {
            throw new Exception("nome_invalido");
        }
        File target = new File(source.getParentFile(), clean);
        if (!source.renameTo(target)) throw new Exception("nao_foi_possivel_renomear");
        JSONObject result = new JSONObject();
        result.put("from", source.getAbsolutePath());
        result.put("path", target.getAbsolutePath());
        return result;
    }

    public static JSONObject delete(String path) throws Exception {
        File target = resolve(path);
        if (target.getAbsolutePath().equals(rootFor(target))) throw new Exception("nao_pode_excluir_raiz");
        deleteRecursive(target);
        JSONObject result = new JSONObject();
        result.put("path", target.getAbsolutePath());
        return result;
    }

    private static void deleteRecursive(File file) throws Exception {
        if (file.isDirectory()) {
            File[] children = file.listFiles();
            if (children != null) {
                for (File child : children) deleteRecursive(child);
            }
        }
        if (!file.delete()) throw new Exception("nao_foi_possivel_excluir");
    }
}
