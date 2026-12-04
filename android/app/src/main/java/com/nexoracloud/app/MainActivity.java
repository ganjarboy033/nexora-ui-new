package com.nexoracloud.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(NexoraTdlibPlugin.class);
        registerPlugin(NexoraDevicePlugin.class);
        registerPlugin(NexoraCloudHttpPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
