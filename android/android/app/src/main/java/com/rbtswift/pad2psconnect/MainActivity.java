package com.rbtswift.pad2psconnect;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(Pad2PSConnectPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
