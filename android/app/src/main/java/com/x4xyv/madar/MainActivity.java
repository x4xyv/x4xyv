package com.x4xyv.madar;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    /** هل التطبيق أمام الطالب الآن؟ يقرأها PushService حتى لا يرن فوق منبّه الواجهة. */
    static volatile boolean visible;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(MadarPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        Notices.channels(this);
        if (getBridge() != null) {
            getBridge().getWebView().setWebChromeClient(new FullscreenClient(getBridge()));
        }
    }

    @Override
    public void onStart() {
        super.onStart();
        visible = true;
    }

    @Override
    public void onStop() {
        visible = false;
        super.onStop();
    }
}
