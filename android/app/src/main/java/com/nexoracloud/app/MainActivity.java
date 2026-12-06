package com.nexoracloud.app;

import android.os.Bundle;
import androidx.activity.OnBackPressedCallback;
import androidx.annotation.NonNull;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.PluginHandle;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(NexoraTdlibPlugin.class);
        registerPlugin(NexoraDevicePlugin.class);
        registerPlugin(NexoraCloudHttpPlugin.class);
        super.onCreate(savedInstanceState);

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (getBridge() != null && getBridge().getWebView() != null) {
                    getBridge().getWebView().evaluateJavascript(
                        "(function(){try{return window.__nexoraHandleBack?window.__nexoraHandleBack():'EXIT';}catch(e){return 'EXIT';}})()",
                        value -> {
                            if ("\"HANDLED\"".equals(value)) {
                                return;
                            }
                            if (NexoraTransferForegroundService.isServiceRunning()) {
                                moveTaskToBack(true);
                            } else {
                                finish();
                            }
                        }
                    );
                } else {
                    finish();
                }
            }
        });
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, @NonNull String[] permissions, @NonNull int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if ((requestCode == NexoraDevicePlugin.REQ_MEDIA_PERMS || requestCode == NexoraDevicePlugin.REQ_NOTIF_PERMS)
                && getBridge() != null) {
            PluginHandle handle = getBridge().getPlugin("NexoraDevice");
            if (handle != null && handle.getInstance() instanceof NexoraDevicePlugin) {
                NexoraDevicePlugin plugin = (NexoraDevicePlugin) handle.getInstance();
                if (requestCode == NexoraDevicePlugin.REQ_NOTIF_PERMS) {
                    plugin.onNotificationPermissionResult();
                } else {
                    plugin.onNativePermissionsResult();
                }
            }
        }
    }
}
