package com.nexoracloud.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;

import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;

public class NexoraTransferForegroundService extends Service {

    public static final String CHANNEL_ID = "nexora_transfers";
    public static final int NOTIF_ID = 4102;

    public static final String ACTION_START = "com.nexoracloud.app.action.TRANSFER_START";
    public static final String ACTION_UPDATE = "com.nexoracloud.app.action.TRANSFER_UPDATE";
    public static final String ACTION_STOP = "com.nexoracloud.app.action.TRANSFER_STOP";
    public static final String ACTION_USER_CANCEL = "com.nexoracloud.app.action.TRANSFER_USER_CANCEL";

    public static final String EXTRA_TITLE = "title";
    public static final String EXTRA_SUBTITLE = "subtitle";
    public static final String EXTRA_PROGRESS = "progress";
    public static final String EXTRA_INDETERMINATE = "indeterminate";
    public static final String EXTRA_MODE = "mode";

    private static volatile boolean running = false;

    private PowerManager.WakeLock wakeLock = null;
    private WifiManager.WifiLock wifiLock = null;

    public static boolean isServiceRunning() {
        return running;
    }

    @Override
    public void onCreate() {
        super.onCreate();
        ensureNotificationChannel();
        acquireLocks();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null) {
            stopGracefully();
            return START_NOT_STICKY;
        }

        String action = intent.getAction();
        if (ACTION_USER_CANCEL.equals(action)) {
            NexoraDevicePlugin.notifyTransferCancelledFromService();
            stopGracefully();
            return START_NOT_STICKY;
        }
        if (ACTION_STOP.equals(action)) {
            stopGracefully();
            return START_NOT_STICKY;
        }

        String title = intent.getStringExtra(EXTRA_TITLE);
        String subtitle = intent.getStringExtra(EXTRA_SUBTITLE);
        int progress = Math.max(0, Math.min(100, intent.getIntExtra(EXTRA_PROGRESS, 0)));
        boolean indeterminate = intent.getBooleanExtra(EXTRA_INDETERMINATE, false);
        String mode = intent.getStringExtra(EXTRA_MODE);

        if (title == null || title.isEmpty()) {
            title = "Nexora Cloud";
        }
        if (subtitle == null) {
            subtitle = "Menjalankan sinkronisasi di latar belakang...";
        }
        if (mode == null) {
            mode = "backup";
        }

        Notification notif = buildNotification(title, subtitle, progress, indeterminate, mode);

        if (ACTION_START.equals(action) || !running) {
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    ServiceCompat.startForeground(
                            this,
                            NOTIF_ID,
                            notif,
                            ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC
                    );
                } else {
                    startForeground(NOTIF_ID, notif);
                }
                running = true;
            } catch (Throwable t) {
                running = false;
                stopSelf();
                return START_NOT_STICKY;
            }
        } else {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) {
                nm.notify(NOTIF_ID, notif);
            }
        }

        return START_NOT_STICKY;
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        super.onTaskRemoved(rootIntent);
        // Keep active transfer service alive until explicit stop/cancel
    }

    @Override
    public void onDestroy() {
        running = false;
        releaseLocks();
        super.onDestroy();
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    private void stopGracefully() {
        running = false;
        releaseLocks();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            stopForeground(STOP_FOREGROUND_REMOVE);
        } else {
            stopForeground(true);
        }
        stopSelf();
    }

    private void ensureNotificationChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        NotificationChannel existing = nm.getNotificationChannel(CHANNEL_ID);
        if (existing != null) return;
        NotificationChannel ch = new NotificationChannel(
                CHANNEL_ID,
                "Cadangan & Unduhan Latar Belakang",
                NotificationManager.IMPORTANCE_LOW
        );
        ch.setDescription("Menampilkan progres pencadangan dan pengunduhan Nexora Cloud saat layar mati atau aplikasi diminimalkan.");
        ch.setShowBadge(false);
        nm.createNotificationChannel(ch);
    }

    private Notification buildNotification(
            String title,
            String subtitle,
            int progress,
            boolean indeterminate,
            String mode
    ) {
        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int piFlags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                ? PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                : PendingIntent.FLAG_UPDATE_CURRENT;
        PendingIntent openPending = PendingIntent.getActivity(this, 1001, openIntent, piFlags);

        Intent cancelIntent = new Intent(this, NexoraTransferForegroundService.class);
        cancelIntent.setAction(ACTION_USER_CANCEL);
        PendingIntent cancelPending = PendingIntent.getService(this, 1002, cancelIntent, piFlags);

        int iconRes = "download".equalsIgnoreCase(mode)
                ? android.R.drawable.stat_sys_download
                : android.R.drawable.stat_sys_upload;

        return new NotificationCompat.Builder(this, CHANNEL_ID)
                .setSmallIcon(iconRes)
                .setContentTitle(title)
                .setContentText(subtitle)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(subtitle))
                .setOnlyAlertOnce(true)
                .setOngoing(true)
                .setSilent(true)
                .setProgress(100, progress, indeterminate)
                .setContentIntent(openPending)
                .addAction(android.R.drawable.ic_menu_close_clear_cancel, "Hentikan", cancelPending)
                .setPriority(NotificationCompat.PRIORITY_LOW)
                .setCategory(NotificationCompat.CATEGORY_PROGRESS)
                .build();
    }

    private void acquireLocks() {
        try {
            if (wakeLock == null) {
                PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
                if (pm != null) {
                    wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "NexoraCloud::TransferWakeLock");
                    wakeLock.setReferenceCounted(false);
                    wakeLock.acquire(60L * 60L * 1000L);
                }
            }
        } catch (Throwable ignored) {}

        try {
            if (wifiLock == null) {
                WifiManager wm = (WifiManager) getApplicationContext().getSystemService(Context.WIFI_SERVICE);
                if (wm != null) {
                    int lockType = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
                            ? WifiManager.WIFI_MODE_FULL_LOW_LATENCY
                            : WifiManager.WIFI_MODE_FULL_HIGH_PERF;
                    wifiLock = wm.createWifiLock(lockType, "NexoraCloud::TransferWifiLock");
                    wifiLock.setReferenceCounted(false);
                    wifiLock.acquire();
                }
            }
        } catch (Throwable ignored) {}
    }

    private void releaseLocks() {
        try {
            if (wakeLock != null && wakeLock.isHeld()) {
                wakeLock.release();
            }
        } catch (Throwable ignored) {}
        wakeLock = null;

        try {
            if (wifiLock != null && wifiLock.isHeld()) {
                wifiLock.release();
            }
        } catch (Throwable ignored) {}
        wifiLock = null;
    }
}
