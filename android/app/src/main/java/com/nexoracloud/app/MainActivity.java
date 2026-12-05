package com.nexoracloud.app;

import android.os.Bundle;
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
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, @NonNull String[] permissions, @NonNull int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == NexoraDevicePlugin.REQ_MEDIA_PERMS && getBridge() != null) {
            PluginHandle handle = getBridge().getPlugin("NexoraDevice");
            if (handle != null && handle.getInstance() instanceof NexoraDevicePlugin) {
                ((NexoraDevicePlugin) handle.getInstance()).onNativePermissionsResult();
            }
        }
    }
}
