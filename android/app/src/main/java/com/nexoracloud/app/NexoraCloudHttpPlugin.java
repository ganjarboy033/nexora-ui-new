package com.nexoracloud.app;

import android.net.Uri;
import android.util.Base64;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Iterator;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(name = "NexoraCloudHttp")
public class NexoraCloudHttpPlugin extends Plugin {

    private final ExecutorService executor = Executors.newCachedThreadPool();

    @PluginMethod
    public void request(PluginCall call) {
        String method = call.getString("method", "GET");
        String urlStr = call.getString("url", "");
        JSObject headersObj = call.getObject("headers", new JSObject());
        String bodyStr = call.getString("body", null);
        String bodyBase64 = call.getString("bodyBase64", null);
        String contentUri = call.getString("contentUri", null);
        boolean responseBase64 = Boolean.TRUE.equals(call.getBoolean("responseBase64", false));
        Integer timeoutObj = call.getInt("timeoutMs", 60000);
        int timeoutMs = timeoutObj != null ? timeoutObj : 60000;

        if (urlStr == null || urlStr.trim().isEmpty()) {
            call.reject("URL permintaan kosong.");
            return;
        }

        executor.execute(() -> {
            HttpURLConnection conn = null;
            try {
                URL url = new URL(urlStr);
                conn = (HttpURLConnection) url.openConnection();
                conn.setRequestMethod(method != null ? method : "GET");
                conn.setConnectTimeout(Math.min(timeoutMs, 30000));
                conn.setReadTimeout(timeoutMs);
                conn.setInstanceFollowRedirects(true);

                if (headersObj != null) {
                    Iterator<String> keys = headersObj.keys();
                    while (keys.hasNext()) {
                        String k = keys.next();
                        String v = headersObj.getString(k);
                        if (v != null) conn.setRequestProperty(k, v);
                    }
                }

                if (contentUri != null && !contentUri.isEmpty()) {
                    conn.setDoOutput(true);
                    conn.setChunkedStreamingMode(65536);
                    Uri uri = Uri.parse(contentUri);
                    try (InputStream in = getContext().getContentResolver().openInputStream(uri);
                         OutputStream out = conn.getOutputStream()) {
                        if (in == null) throw new IllegalStateException("Gagal membuka contentUri untuk upload.");
                        byte[] buf = new byte[65536];
                        int n;
                        while ((n = in.read(buf)) > 0) {
                            out.write(buf, 0, n);
                        }
                        out.flush();
                    }
                } else if (bodyBase64 != null && !bodyBase64.isEmpty()) {
                    byte[] raw = Base64.decode(bodyBase64, Base64.DEFAULT);
                    conn.setDoOutput(true);
                    conn.setFixedLengthStreamingMode(raw.length);
                    try (OutputStream out = conn.getOutputStream()) {
                        out.write(raw);
                        out.flush();
                    }
                } else if (bodyStr != null) {
                    byte[] raw = bodyStr.getBytes(StandardCharsets.UTF_8);
                    conn.setDoOutput(true);
                    conn.setFixedLengthStreamingMode(raw.length);
                    try (OutputStream out = conn.getOutputStream()) {
                        out.write(raw);
                        out.flush();
                    }
                }

                int status = conn.getResponseCode();
                InputStream respStream = status >= 400 ? conn.getErrorStream() : conn.getInputStream();
                ByteArrayOutputStream baos = new ByteArrayOutputStream();
                if (respStream != null) {
                    byte[] buf = new byte[32768];
                    int n;
                    while ((n = respStream.read(buf)) > 0) {
                        baos.write(buf, 0, n);
                    }
                    respStream.close();
                }

                JSObject respHeaders = new JSObject();
                Map<String, List<String>> hdrMap = conn.getHeaderFields();
                if (hdrMap != null) {
                    for (Map.Entry<String, List<String>> entry : hdrMap.entrySet()) {
                        if (entry.getKey() != null && entry.getValue() != null && !entry.getValue().isEmpty()) {
                            respHeaders.put(entry.getKey().toLowerCase(), entry.getValue().get(0));
                        }
                    }
                }

                byte[] respBytes = baos.toByteArray();
                JSObject out = new JSObject();
                out.put("status", status);
                out.put("headers", respHeaders);
                if (responseBase64) {
                    out.put("bodyBase64", Base64.encodeToString(respBytes, Base64.NO_WRAP));
                } else {
                    out.put("body", new String(respBytes, StandardCharsets.UTF_8));
                }
                call.resolve(out);
            } catch (Exception e) {
                call.reject(e.getMessage());
            } finally {
                if (conn != null) conn.disconnect();
            }
        });
    }
}
