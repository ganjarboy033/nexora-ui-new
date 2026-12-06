package com.nexoracloud.app;

import android.Manifest;
import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.hardware.biometrics.BiometricPrompt;
import android.media.MediaMetadataRetriever;
import android.net.Uri;
import android.os.Build;
import android.os.CancellationSignal;
import android.os.Environment;
import android.os.StatFs;
import android.os.storage.StorageManager;
import android.os.storage.StorageVolume;
import android.provider.MediaStore;
import android.util.Base64;
import android.util.Size;

import androidx.appcompat.app.AppCompatActivity;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.lang.ref.WeakReference;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(name = "NexoraDevice")
public class NexoraDevicePlugin extends Plugin {

    public static final int REQ_MEDIA_PERMS = 9102;
    public static final int REQ_NOTIF_PERMS = 9103;
    private static volatile WeakReference<NexoraDevicePlugin> activeInstance = new WeakReference<>(null);

    private final ExecutorService executor = Executors.newCachedThreadPool();
    private final Object permLock = new Object();
    private volatile PluginCall pendingPermCall = null;
    private volatile PluginCall pendingNotifCall = null;

    @Override
    public void load() {
        super.load();
        activeInstance = new WeakReference<>(this);
    }

    public static void notifyTransferCancelledFromService() {
        NexoraDevicePlugin instance = activeInstance.get();
        if (instance != null) {
            JSObject payload = new JSObject();
            payload.put("reason", "notification_stop");
            instance.notifyListeners("transferCancelled", payload, true);
        }
    }

    private boolean hasMediaAccess() {
        Context ctx = getContext();
        if (ctx == null) return false;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            return ContextCompat.checkSelfPermission(ctx, Manifest.permission.READ_MEDIA_IMAGES) == PackageManager.PERMISSION_GRANTED
                    || ContextCompat.checkSelfPermission(ctx, Manifest.permission.READ_MEDIA_VIDEO) == PackageManager.PERMISSION_GRANTED
                    || ContextCompat.checkSelfPermission(ctx, Manifest.permission.READ_MEDIA_VISUAL_USER_SELECTED) == PackageManager.PERMISSION_GRANTED;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            return ContextCompat.checkSelfPermission(ctx, Manifest.permission.READ_MEDIA_IMAGES) == PackageManager.PERMISSION_GRANTED
                    || ContextCompat.checkSelfPermission(ctx, Manifest.permission.READ_MEDIA_VIDEO) == PackageManager.PERMISSION_GRANTED;
        }
        return ContextCompat.checkSelfPermission(ctx, Manifest.permission.READ_EXTERNAL_STORAGE) == PackageManager.PERMISSION_GRANTED;
    }

    private boolean hasFullMediaPermissions() {
        Context ctx = getContext();
        if (ctx == null) return false;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            boolean hasImg = ContextCompat.checkSelfPermission(ctx, Manifest.permission.READ_MEDIA_IMAGES) == PackageManager.PERMISSION_GRANTED;
            boolean hasVid = ContextCompat.checkSelfPermission(ctx, Manifest.permission.READ_MEDIA_VIDEO) == PackageManager.PERMISSION_GRANTED;
            boolean hasSel = ContextCompat.checkSelfPermission(ctx, Manifest.permission.READ_MEDIA_VISUAL_USER_SELECTED) == PackageManager.PERMISSION_GRANTED;
            return (hasImg && hasVid) || hasSel;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            boolean hasImg = ContextCompat.checkSelfPermission(ctx, Manifest.permission.READ_MEDIA_IMAGES) == PackageManager.PERMISSION_GRANTED;
            boolean hasVid = ContextCompat.checkSelfPermission(ctx, Manifest.permission.READ_MEDIA_VIDEO) == PackageManager.PERMISSION_GRANTED;
            return hasImg && hasVid;
        }
        return ContextCompat.checkSelfPermission(ctx, Manifest.permission.READ_EXTERNAL_STORAGE) == PackageManager.PERMISSION_GRANTED;
    }

    @PluginMethod
    public void checkMediaPermissions(PluginCall call) {
        JSObject res = new JSObject();
        res.put("granted", hasMediaAccess());
        res.put("fullGranted", hasFullMediaPermissions());
        res.put("sdkInt", Build.VERSION.SDK_INT);
        call.resolve(res);
    }

    @PluginMethod
    public void requestMediaPermissions(PluginCall call) {
        if (hasFullMediaPermissions()) {
            JSObject res = new JSObject();
            res.put("granted", true);
            call.resolve(res);
            return;
        }

        AppCompatActivity act = getActivity();
        Context ctx = getContext();
        if (act == null || ctx == null || act.isFinishing() || act.isDestroyed()) {
            JSObject res = new JSObject();
            res.put("granted", hasMediaAccess());
            call.resolve(res);
            return;
        }

        final List<String> perms = new ArrayList<>();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            if (ContextCompat.checkSelfPermission(ctx, Manifest.permission.READ_MEDIA_IMAGES) != PackageManager.PERMISSION_GRANTED) {
                perms.add(Manifest.permission.READ_MEDIA_IMAGES);
            }
            if (ContextCompat.checkSelfPermission(ctx, Manifest.permission.READ_MEDIA_VIDEO) != PackageManager.PERMISSION_GRANTED) {
                perms.add(Manifest.permission.READ_MEDIA_VIDEO);
            }
            if (!perms.isEmpty()) {
                perms.add(Manifest.permission.READ_MEDIA_VISUAL_USER_SELECTED);
            }
        } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(ctx, Manifest.permission.READ_MEDIA_IMAGES) != PackageManager.PERMISSION_GRANTED) {
                perms.add(Manifest.permission.READ_MEDIA_IMAGES);
            }
            if (ContextCompat.checkSelfPermission(ctx, Manifest.permission.READ_MEDIA_VIDEO) != PackageManager.PERMISSION_GRANTED) {
                perms.add(Manifest.permission.READ_MEDIA_VIDEO);
            }
        } else {
            perms.add(Manifest.permission.READ_EXTERNAL_STORAGE);
        }

        if (perms.isEmpty()) {
            JSObject res = new JSObject();
            res.put("granted", hasMediaAccess());
            call.resolve(res);
            return;
        }

        PluginCall staleCall;
        synchronized (permLock) {
            staleCall = pendingPermCall;
            pendingPermCall = call;
        }
        if (staleCall != null) {
            try {
                JSObject staleRes = new JSObject();
                staleRes.put("granted", hasMediaAccess());
                staleCall.resolve(staleRes);
            } catch (Throwable ignored) {}
        }

        act.runOnUiThread(() -> {
            try {
                ActivityCompat.requestPermissions(act, perms.toArray(new String[0]), REQ_MEDIA_PERMS);
            } catch (Throwable t) {
                PluginCall active;
                synchronized (permLock) {
                    active = pendingPermCall;
                    pendingPermCall = null;
                }
                if (active != null) {
                    JSObject res = new JSObject();
                    res.put("granted", hasMediaAccess());
                    active.resolve(res);
                }
            }
        });
    }

    public void onNativePermissionsResult() {
        PluginCall active;
        synchronized (permLock) {
            active = pendingPermCall;
            pendingPermCall = null;
        }
        if (active != null) {
            JSObject res = new JSObject();
            res.put("granted", hasMediaAccess());
            active.resolve(res);
        }
    }

    @PluginMethod
    public void scanDeviceMedia(PluginCall call) {
        Integer limitObj = call.getInt("limit", 400);
        int perTypeLimit = limitObj != null ? Math.max(20, Math.min(2000, limitObj)) : 400;

        if (!hasMediaAccess()) {
            call.reject("Izin akses media perangkat belum diberikan.");
            return;
        }

        executor.execute(() -> {
            try {
                List<JSObject> merged = new ArrayList<>();
                ContentResolver cr = getContext().getContentResolver();

                // 1. Scan Photos independently up to perTypeLimit
                try {
                    queryMediaStore(cr, MediaStore.Images.Media.EXTERNAL_CONTENT_URI, false, perTypeLimit, merged);
                } catch (SecurityException ignored) {}

                // 2. Scan Videos independently up to perTypeLimit (never starved by photo count)
                try {
                    queryMediaStore(cr, MediaStore.Video.Media.EXTERNAL_CONTENT_URI, true, perTypeLimit, merged);
                } catch (SecurityException ignored) {}

                // 3. Merge-sort combined photos & videos newest-first by modifiedAtMs / takenAtMs
                Collections.sort(merged, (a, b) -> {
                    long ta = a.optLong("modifiedAtMs", a.optLong("takenAtMs", 0L));
                    long tb = b.optLong("modifiedAtMs", b.optLong("takenAtMs", 0L));
                    return Long.compare(tb, ta);
                });

                JSArray items = new JSArray();
                for (JSObject row : merged) {
                    items.put(row);
                }

                JSObject res = new JSObject();
                res.put("items", items);
                res.put("count", items.length());
                call.resolve(res);
            } catch (Exception e) {
                call.reject(e.getMessage());
            }
        });
    }

    private void queryMediaStore(ContentResolver cr, Uri collection, boolean isVideo, int limit, List<JSObject> out) {
        String[] projection = new String[]{
                MediaStore.MediaColumns._ID,
                MediaStore.MediaColumns.DISPLAY_NAME,
                MediaStore.MediaColumns.MIME_TYPE,
                MediaStore.MediaColumns.SIZE,
                MediaStore.MediaColumns.DATE_TAKEN,
                MediaStore.MediaColumns.DATE_MODIFIED,
                MediaStore.MediaColumns.BUCKET_DISPLAY_NAME,
                MediaStore.MediaColumns.WIDTH,
                MediaStore.MediaColumns.HEIGHT,
                MediaStore.MediaColumns.DATA,
                isVideo ? MediaStore.Video.VideoColumns.DURATION : MediaStore.MediaColumns.DATE_ADDED
        };

        String sortOrder = MediaStore.MediaColumns.DATE_MODIFIED + " DESC";
        try (Cursor cursor = cr.query(collection, projection, null, null, sortOrder)) {
            if (cursor == null) return;
            int idCol = cursor.getColumnIndexOrThrow(MediaStore.MediaColumns._ID);
            int nameCol = cursor.getColumnIndexOrThrow(MediaStore.MediaColumns.DISPLAY_NAME);
            int mimeCol = cursor.getColumnIndexOrThrow(MediaStore.MediaColumns.MIME_TYPE);
            int sizeCol = cursor.getColumnIndexOrThrow(MediaStore.MediaColumns.SIZE);
            int takenCol = cursor.getColumnIndex(MediaStore.MediaColumns.DATE_TAKEN);
            int modCol = cursor.getColumnIndex(MediaStore.MediaColumns.DATE_MODIFIED);
            int bucketCol = cursor.getColumnIndex(MediaStore.MediaColumns.BUCKET_DISPLAY_NAME);
            int wCol = cursor.getColumnIndex(MediaStore.MediaColumns.WIDTH);
            int hCol = cursor.getColumnIndex(MediaStore.MediaColumns.HEIGHT);
            int dataCol = cursor.getColumnIndex(MediaStore.MediaColumns.DATA);
            int durCol = isVideo ? cursor.getColumnIndex(MediaStore.Video.VideoColumns.DURATION) : -1;

            int count = 0;
            while (cursor.moveToNext() && count < limit) {
                long id = cursor.getLong(idCol);
                String name = cursor.getString(nameCol);
                if (name == null || name.isEmpty()) continue;
                String mime = cursor.getString(mimeCol);
                if (mime == null || mime.isEmpty()) mime = isVideo ? "video/mp4" : "image/jpeg";
                long size = cursor.getLong(sizeCol);
                long takenMs = takenCol >= 0 ? cursor.getLong(takenCol) : 0L;
                long modSec = modCol >= 0 ? cursor.getLong(modCol) : 0L;
                long tsMs = takenMs > 0L ? takenMs : (modSec > 0L ? modSec * 1000L : System.currentTimeMillis());
                String bucket = bucketCol >= 0 ? cursor.getString(bucketCol) : "Kamera";
                if (bucket == null || bucket.isEmpty()) bucket = "Kamera";
                int width = wCol >= 0 ? cursor.getInt(wCol) : 0;
                int height = hCol >= 0 ? cursor.getInt(hCol) : 0;
                String dataPath = dataCol >= 0 ? cursor.getString(dataCol) : "";
                long durMs = (durCol >= 0) ? cursor.getLong(durCol) : 0L;

                Uri itemUri = ContentUris.withAppendedId(collection, id);

                JSObject row = new JSObject();
                row.put("mediaId", id);
                row.put("contentUri", itemUri.toString());
                row.put("name", name);
                row.put("mime", mime);
                row.put("sizeBytes", size);
                row.put("takenAtMs", tsMs);
                row.put("modifiedAtMs", modSec > 0L ? modSec * 1000L : tsMs);
                row.put("bucket", bucket);
                row.put("width", width);
                row.put("height", height);
                row.put("durationSec", durMs > 0L ? Math.round(durMs / 1000.0) : 0);
                row.put("localPath", dataPath != null && !dataPath.isEmpty() ? dataPath : bucket + "/" + name);
                out.add(row);
                count++;
            }
        }
    }

    @PluginMethod
    public void getMediaThumbnail(PluginCall call) {
        String contentUriStr = call.getString("contentUri", "");
        Integer maxSizeObj = call.getInt("maxSize", 360);
        int maxSize = maxSizeObj != null ? maxSizeObj : 360;
        if (contentUriStr == null || contentUriStr.isEmpty()) {
            call.reject("contentUri kosong.");
            return;
        }
        executor.execute(() -> {
            Bitmap bmp = null;
            try {
                Uri uri = Uri.parse(contentUriStr);
                ContentResolver cr = getContext().getContentResolver();
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    try {
                        bmp = cr.loadThumbnail(uri, new Size(maxSize, maxSize), null);
                    } catch (Throwable ignored) {}
                } else {
                    try {
                        long id = ContentUris.parseId(uri);
                        String str = uri.toString();
                        if (str.contains("/video/")) {
                            bmp = MediaStore.Video.Thumbnails.getThumbnail(cr, id, MediaStore.Video.Thumbnails.MINI_KIND, null);
                        } else {
                            bmp = MediaStore.Images.Thumbnails.getThumbnail(cr, id, MediaStore.Images.Thumbnails.MINI_KIND, null);
                        }
                    } catch (Throwable ignored) {}
                }

                // Fallback for video content URIs when MediaStore hasn't cached a thumbnail yet
                if (bmp == null && contentUriStr.contains("/video")) {
                    MediaMetadataRetriever mmr = new MediaMetadataRetriever();
                    try {
                        mmr.setDataSource(getContext(), uri);
                        Bitmap frame = mmr.getFrameAtTime(500000L, MediaMetadataRetriever.OPTION_CLOSEST_SYNC);
                        if (frame == null) frame = mmr.getFrameAtTime(-1L);
                        if (frame != null) {
                            bmp = scaleBitmapDown(frame, maxSize);
                            if (bmp != frame) frame.recycle();
                        }
                    } catch (Throwable ignored) {
                    } finally {
                        try { mmr.release(); } catch (Throwable ignored) {}
                    }
                }

                if (bmp == null) {
                    JSObject res = new JSObject();
                    res.put("dataUrl", "");
                    call.resolve(res);
                    return;
                }
                ByteArrayOutputStream baos = new ByteArrayOutputStream();
                bmp.compress(Bitmap.CompressFormat.JPEG, 80, baos);
                bmp.recycle();
                String b64 = Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP);
                JSObject res = new JSObject();
                res.put("dataUrl", "data:image/jpeg;base64," + b64);
                call.resolve(res);
            } catch (Exception e) {
                if (bmp != null && !bmp.isRecycled()) bmp.recycle();
                JSObject res = new JSObject();
                res.put("dataUrl", "");
                call.resolve(res);
            }
        });
    }

    private static Bitmap scaleBitmapDown(Bitmap src, int maxDim) {
        int w = src.getWidth();
        int h = src.getHeight();
        if (w <= 0 || h <= 0 || (w <= maxDim && h <= maxDim)) return src;
        float ratio = Math.min((float) maxDim / w, (float) maxDim / h);
        int nw = Math.max(1, Math.round(w * ratio));
        int nh = Math.max(1, Math.round(h * ratio));
        return Bitmap.createScaledBitmap(src, nw, nh, true);
    }

    @PluginMethod
    public void readContentHeader(PluginCall call) {
        String contentUriStr = call.getString("contentUri", "");
        Integer maxBytesObj = call.getInt("maxBytes", 65536);
        int maxBytes = maxBytesObj != null ? Math.max(64, Math.min(262144, maxBytesObj)) : 65536;
        if (contentUriStr == null || contentUriStr.isEmpty()) {
            call.reject("contentUri kosong.");
            return;
        }
        executor.execute(() -> {
            try {
                Uri uri = Uri.parse(contentUriStr);
                try (InputStream in = getContext().getContentResolver().openInputStream(uri)) {
                    if (in == null) {
                        call.reject("Gagal membuka URI berkas.");
                        return;
                    }
                    ByteArrayOutputStream baos = new ByteArrayOutputStream();
                    byte[] buf = new byte[8192];
                    int total = 0;
                    while (total < maxBytes) {
                        int want = Math.min(buf.length, maxBytes - total);
                        int n = in.read(buf, 0, want);
                        if (n <= 0) break;
                        baos.write(buf, 0, n);
                        total += n;
                    }
                    JSObject res = new JSObject();
                    res.put("base64Data", Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP));
                    res.put("bytesRead", total);
                    call.resolve(res);
                }
            } catch (Exception e) {
                call.reject(e.getMessage());
            }
        });
    }

    @PluginMethod
    public void extractLocalThumbnail(PluginCall call) {
        String localPath = call.getString("localPath", "");
        boolean isVideo = Boolean.TRUE.equals(call.getBoolean("isVideo", true));
        Integer maxSizeObj = call.getInt("maxSize", 360);
        int maxSize = maxSizeObj != null ? maxSizeObj : 360;
        if (localPath == null || localPath.isEmpty()) {
            JSObject res = new JSObject();
            res.put("dataUrl", "");
            call.resolve(res);
            return;
        }
        executor.execute(() -> {
            Bitmap bmp = null;
            int durationSec = 0;
            int width = 0;
            int height = 0;
            try {
                File f = new File(localPath);
                if (!f.isFile() || f.length() < 32) {
                    JSObject res = new JSObject();
                    res.put("dataUrl", "");
                    call.resolve(res);
                    return;
                }
                if (isVideo) {
                    MediaMetadataRetriever mmr = new MediaMetadataRetriever();
                    try {
                        mmr.setDataSource(localPath);
                        String durStr = mmr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION);
                        String wStr = mmr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH);
                        String hStr = mmr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT);
                        if (durStr != null) durationSec = (int) Math.round(Long.parseLong(durStr) / 1000.0);
                        if (wStr != null) width = Integer.parseInt(wStr);
                        if (hStr != null) height = Integer.parseInt(hStr);
                        Bitmap frame = mmr.getFrameAtTime(500000L, MediaMetadataRetriever.OPTION_CLOSEST_SYNC);
                        if (frame == null) frame = mmr.getFrameAtTime(-1L);
                        if (frame != null) {
                            bmp = scaleBitmapDown(frame, maxSize);
                            if (bmp != frame) frame.recycle();
                        }
                    } finally {
                        try { mmr.release(); } catch (Throwable ignored) {}
                    }
                } else {
                    BitmapFactory.Options bounds = new BitmapFactory.Options();
                    bounds.inJustDecodeBounds = true;
                    BitmapFactory.decodeFile(localPath, bounds);
                    width = bounds.outWidth;
                    height = bounds.outHeight;
                    int sample = 1;
                    while ((bounds.outWidth / sample) > maxSize * 2 || (bounds.outHeight / sample) > maxSize * 2) {
                        sample *= 2;
                    }
                    BitmapFactory.Options opts = new BitmapFactory.Options();
                    opts.inSampleSize = sample;
                    Bitmap decoded = BitmapFactory.decodeFile(localPath, opts);
                    if (decoded != null) {
                        bmp = scaleBitmapDown(decoded, maxSize);
                        if (bmp != decoded) decoded.recycle();
                    }
                }
                JSObject res = new JSObject();
                if (bmp != null) {
                    ByteArrayOutputStream baos = new ByteArrayOutputStream();
                    bmp.compress(Bitmap.CompressFormat.JPEG, 80, baos);
                    bmp.recycle();
                    res.put("dataUrl", "data:image/jpeg;base64," + Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP));
                } else {
                    res.put("dataUrl", "");
                }
                res.put("durationSec", durationSec);
                res.put("width", width);
                res.put("height", height);
                call.resolve(res);
            } catch (Throwable t) {
                if (bmp != null && !bmp.isRecycled()) bmp.recycle();
                JSObject res = new JSObject();
                res.put("dataUrl", "");
                res.put("error", t.getMessage() != null ? t.getMessage() : "decode_error");
                call.resolve(res);
            }
        });
    }

    @PluginMethod
    public void readContentBytes(PluginCall call) {
        String contentUriStr = call.getString("contentUri", "");
        Integer maxBytesObj = call.getInt("maxBytes", 25 * 1024 * 1024);
        int maxBytes = maxBytesObj != null ? maxBytesObj : 25 * 1024 * 1024;
        if (contentUriStr == null || contentUriStr.isEmpty()) {
            call.reject("contentUri kosong.");
            return;
        }
        executor.execute(() -> {
            try {
                Uri uri = Uri.parse(contentUriStr);
                try (InputStream in = getContext().getContentResolver().openInputStream(uri)) {
                    if (in == null) {
                        call.reject("Gagal membuka URI berkas.");
                        return;
                    }
                    ByteArrayOutputStream baos = new ByteArrayOutputStream();
                    byte[] buf = new byte[32768];
                    int n;
                    int total = 0;
                    while ((n = in.read(buf)) > 0) {
                        if (total + n > maxBytes) {
                            call.reject("Ukuran berkas melebihi batas pembacaan langsung (" + (maxBytes / (1024 * 1024)) + " MB).");
                            return;
                        }
                        baos.write(buf, 0, n);
                        total += n;
                    }
                    JSObject res = new JSObject();
                    res.put("base64Data", Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP));
                    res.put("sizeBytes", total);
                    call.resolve(res);
                }
            } catch (Exception e) {
                call.reject(e.getMessage());
            }
        });
    }

    @PluginMethod
    public void getStorageStats(PluginCall call) {
        executor.execute(() -> {
            try {
                StatFs stat = new StatFs(Environment.getDataDirectory().getAbsolutePath());
                long total = Math.max(0L, stat.getTotalBytes());
                long avail = Math.max(0L, stat.getAvailableBytes());
                long used = Math.max(0L, total - avail);

                JSArray vols = new JSArray();
                JSObject internal = new JSObject();
                internal.put("id", "internal");
                internal.put("label", "Penyimpanan Internal");
                internal.put("kind", "Internal");
                internal.put("totalBytes", total);
                internal.put("availableBytes", avail);
                internal.put("usedBytes", used);
                vols.put(internal);

                StorageManager sm = (StorageManager) getContext().getSystemService(Context.STORAGE_SERVICE);
                if (sm != null) {
                    List<StorageVolume> list = sm.getStorageVolumes();
                    for (int i = 0; i < list.size(); i++) {
                        StorageVolume sv = list.get(i);
                        if (!sv.isRemovable() || sv.isPrimary()) continue;
                        JSObject rv = new JSObject();
                        rv.put("id", "removable_" + i);
                        rv.put("label", sv.getDescription(getContext()));
                        rv.put("kind", "SD Card / OTG");
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R && sv.getDirectory() != null) {
                            try {
                                StatFs rs = new StatFs(sv.getDirectory().getAbsolutePath());
                                long rt = rs.getTotalBytes();
                                long ra = rs.getAvailableBytes();
                                rv.put("totalBytes", rt);
                                rv.put("availableBytes", ra);
                                rv.put("usedBytes", Math.max(0L, rt - ra));
                            } catch (Throwable ignored) {}
                        }
                        vols.put(rv);
                    }
                }

                JSObject res = new JSObject();
                res.put("internalTotalBytes", total);
                res.put("internalAvailableBytes", avail);
                res.put("internalUsedBytes", used);
                res.put("volumes", vols);
                call.resolve(res);
            } catch (Exception e) {
                call.reject(e.getMessage());
            }
        });
    }

    @PluginMethod
    public void saveBase64ToDownloads(PluginCall call) {
        String fileName = call.getString("fileName", "nexora-download.bin");
        String mimeType = call.getString("mimeType", "application/octet-stream");
        String base64Data = call.getString("base64Data", "");
        String contentUri = call.getString("contentUri", "");
        executor.execute(() -> {
            try {
                byte[] bytes = null;
                if (base64Data != null && !base64Data.isEmpty()) {
                    bytes = Base64.decode(base64Data, Base64.DEFAULT);
                }
                String safeName = (fileName != null && !fileName.isEmpty()) ? fileName : "nexora-file";
                String mime = (mimeType != null && !mimeType.isEmpty()) ? mimeType : "application/octet-stream";

                String savedUri;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    ContentValues cv = new ContentValues();
                    cv.put(MediaStore.Downloads.DISPLAY_NAME, safeName);
                    cv.put(MediaStore.Downloads.MIME_TYPE, mime);
                    cv.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Nexora Cloud");
                    ContentResolver cr = getContext().getContentResolver();
                    Uri dst = cr.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv);
                    if (dst == null) throw new IllegalStateException("Gagal menulis ke Downloads.");
                    try (OutputStream out = cr.openOutputStream(dst)) {
                        if (out == null) throw new IllegalStateException("OutputStream null.");
                        if (bytes != null) {
                            out.write(bytes);
                        } else if (contentUri != null && !contentUri.isEmpty()) {
                            try (InputStream in = cr.openInputStream(Uri.parse(contentUri))) {
                                if (in == null) throw new IllegalStateException("InputStream null.");
                                byte[] buf = new byte[32768];
                                int n;
                                while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                            }
                        }
                    }
                    savedUri = dst.toString();
                } else {
                    File dir = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), "Nexora Cloud");
                    dir.mkdirs();
                    File outFile = new File(dir, safeName);
                    try (FileOutputStream out = new FileOutputStream(outFile)) {
                        if (bytes != null) out.write(bytes);
                    }
                    savedUri = Uri.fromFile(outFile).toString();
                }
                JSObject res = new JSObject();
                res.put("uri", savedUri);
                call.resolve(res);
            } catch (Exception e) {
                call.reject(e.getMessage());
            }
        });
    }

    @PluginMethod
    public void authenticateBiometric(PluginCall call) {
        String title = call.getString("title", "Buka Folder Aman");
        String subtitle = call.getString("subtitle", "Verifikasi sidik jari atau biometrik perangkat");
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) {
            JSObject res = new JSObject();
            res.put("authenticated", false);
            res.put("unsupported", true);
            call.resolve(res);
            return;
        }
        getActivity().runOnUiThread(() -> {
            try {
                BiometricPrompt prompt = new BiometricPrompt.Builder(getActivity())
                        .setTitle(title)
                        .setSubtitle(subtitle)
                        .setNegativeButton("Gunakan PIN", getActivity().getMainExecutor(), (dialog, which) -> {
                            JSObject res = new JSObject();
                            res.put("authenticated", false);
                            res.put("fallbackPin", true);
                            call.resolve(res);
                        })
                        .build();
                prompt.authenticate(new CancellationSignal(), getActivity().getMainExecutor(), new BiometricPrompt.AuthenticationCallback() {
                    @Override
                    public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result) {
                        JSObject res = new JSObject();
                        res.put("authenticated", true);
                        call.resolve(res);
                    }

                    @Override
                    public void onAuthenticationError(int errorCode, CharSequence errString) {
                        JSObject res = new JSObject();
                        res.put("authenticated", false);
                        res.put("error", errString != null ? errString.toString() : "Biometrik dibatalkan");
                        call.resolve(res);
                    }
                });
            } catch (Throwable t) {
                JSObject res = new JSObject();
                res.put("authenticated", false);
                res.put("unsupported", true);
                call.resolve(res);
            }
        });
    }

    @PluginMethod
    public void requestNotificationPermission(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            JSObject res = new JSObject();
            res.put("granted", true);
            call.resolve(res);
            return;
        }
        Context ctx = getContext();
        AppCompatActivity act = getActivity();
        if (ctx != null && ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED) {
            JSObject res = new JSObject();
            res.put("granted", true);
            call.resolve(res);
            return;
        }
        if (act == null || act.isFinishing() || act.isDestroyed()) {
            JSObject res = new JSObject();
            res.put("granted", false);
            call.resolve(res);
            return;
        }
        synchronized (permLock) {
            if (pendingNotifCall != null) {
                JSObject stale = new JSObject();
                stale.put("granted", false);
                pendingNotifCall.resolve(stale);
            }
            pendingNotifCall = call;
        }
        act.runOnUiThread(() -> {
            try {
                ActivityCompat.requestPermissions(act, new String[]{Manifest.permission.POST_NOTIFICATIONS}, REQ_NOTIF_PERMS);
            } catch (Throwable t) {
                onNotificationPermissionResult();
            }
        });
    }

    public void onNotificationPermissionResult() {
        PluginCall active;
        synchronized (permLock) {
            active = pendingNotifCall;
            pendingNotifCall = null;
        }
        if (active != null) {
            boolean granted = Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU
                    || (getContext() != null && ContextCompat.checkSelfPermission(getContext(), Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED);
            JSObject res = new JSObject();
            res.put("granted", granted);
            active.resolve(res);
        }
    }

    @PluginMethod
    public void startTransferForegroundService(PluginCall call) {
        Context ctx = getContext();
        if (ctx == null) {
            call.resolve(new JSObject().put("started", false));
            return;
        }
        Intent intent = new Intent(ctx, NexoraTransferForegroundService.class);
        intent.setAction(NexoraTransferForegroundService.ACTION_START);
        intent.putExtra(NexoraTransferForegroundService.EXTRA_TITLE, call.getString("title", "Nexora Cloud"));
        intent.putExtra(NexoraTransferForegroundService.EXTRA_SUBTITLE, call.getString("subtitle", "Memproses transfer..."));
        intent.putExtra(NexoraTransferForegroundService.EXTRA_PROGRESS, call.getInt("progress", 0));
        intent.putExtra(NexoraTransferForegroundService.EXTRA_INDETERMINATE, Boolean.TRUE.equals(call.getBoolean("indeterminate", false)));
        intent.putExtra(NexoraTransferForegroundService.EXTRA_MODE, call.getString("mode", "backup"));
        try {
            ContextCompat.startForegroundService(ctx, intent);
            call.resolve(new JSObject().put("started", true));
        } catch (Throwable t) {
            call.resolve(new JSObject().put("started", false).put("error", t.getMessage()));
        }
    }

    @PluginMethod
    public void updateTransferForegroundService(PluginCall call) {
        Context ctx = getContext();
        if (ctx == null) {
            call.resolve();
            return;
        }
        Intent intent = new Intent(ctx, NexoraTransferForegroundService.class);
        intent.setAction(NexoraTransferForegroundService.ACTION_UPDATE);
        intent.putExtra(NexoraTransferForegroundService.EXTRA_TITLE, call.getString("title", "Nexora Cloud"));
        intent.putExtra(NexoraTransferForegroundService.EXTRA_SUBTITLE, call.getString("subtitle", "Memproses transfer..."));
        intent.putExtra(NexoraTransferForegroundService.EXTRA_PROGRESS, call.getInt("progress", 0));
        intent.putExtra(NexoraTransferForegroundService.EXTRA_INDETERMINATE, Boolean.TRUE.equals(call.getBoolean("indeterminate", false)));
        intent.putExtra(NexoraTransferForegroundService.EXTRA_MODE, call.getString("mode", "backup"));
        try {
            ctx.startService(intent);
        } catch (Throwable ignored) {}
        call.resolve();
    }

    @PluginMethod
    public void stopTransferForegroundService(PluginCall call) {
        Context ctx = getContext();
        if (ctx != null) {
            Intent intent = new Intent(ctx, NexoraTransferForegroundService.class);
            intent.setAction(NexoraTransferForegroundService.ACTION_STOP);
            try {
                ctx.startService(intent);
            } catch (Throwable ignored) {
                try {
                    ctx.stopService(new Intent(ctx, NexoraTransferForegroundService.class));
                } catch (Throwable ignored2) {}
            }
        }
        call.resolve();
    }
}
