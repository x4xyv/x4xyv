package com.x4xyv.madar;

import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.webkit.CookieManager;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.JSObject;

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
            // عارض منشورات القناة من t.me داخل مدار: يحتاج ملفات تعريف الارتباط الخاصة به ليحسب المشاهدة كما في المتصفح
            CookieManager cookies = CookieManager.getInstance();
            cookies.setAcceptCookie(true);
            cookies.setAcceptThirdPartyCookies(getBridge().getWebView(), true);
        }
    }

    /** FocusGuard أعاد الطالب من تطبيق محجوب: تخبره الواجهة باسمه. */
    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        String pkg = intent == null ? null : intent.getStringExtra("blocked");
        if (pkg == null || getBridge() == null) {
            return;
        }
        String label = pkg;
        try {
            PackageManager pm = getPackageManager();
            label = pm.getApplicationLabel(pm.getApplicationInfo(pkg, 0)).toString();
        } catch (PackageManager.NameNotFoundException e) {
            // يبقى اسم الحزمة
        }
        getBridge().triggerWindowJSEvent("madarblocked", new JSObject().put("pkg", pkg).put("label", label).toString());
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
