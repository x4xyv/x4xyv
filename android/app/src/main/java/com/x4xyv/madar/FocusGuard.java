package com.x4xyv.madar;

import android.accessibilityservice.AccessibilityService;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.SystemClock;
import android.view.accessibility.AccessibilityEvent;
import java.util.Collections;
import java.util.Set;

/**
 * حجب التطبيقات أثناء جلسة التركيز العميق. يقرأ اسم حزمة التطبيق الذي صار أمام الطالب فقط،
 * ولا يقرأ محتوى الشاشة ولا ما يُكتب. إن كان التطبيق محجوباً والجلسة جارية يعيد مدار إلى الواجهة.
 * الواجهة تضبط الحجب من MadarPlugin.guard، والقيم في SharedPreferences حتى يعمل والتطبيق مغلق.
 */
public class FocusGuard extends AccessibilityService {

    static final String PREFS = "focus_guard";
    private long last;

    @Override
    public void onAccessibilityEvent(AccessibilityEvent event) {
        if (event == null || event.getEventType() != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED || event.getPackageName() == null) {
            return;
        }
        String pkg = event.getPackageName().toString();
        if (pkg.equals(getPackageName())) {
            return;
        }
        SharedPreferences prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
        if (!prefs.getBoolean("on", false)) {
            return;
        }
        // حد أمان: إن لم تُبلغ الواجهة بنهاية الجلسة لأي سبب، يتوقف الحجب وحده بعد وقتها
        if (System.currentTimeMillis() > prefs.getLong("until", 0L)) {
            prefs.edit().putBoolean("on", false).apply();
            return;
        }
        Set<String> apps = prefs.getStringSet("apps", Collections.emptySet());
        if (apps == null || !apps.contains(pkg)) {
            return;
        }
        long now = SystemClock.elapsedRealtime();
        if (now - last < 600) {
            return;
        }
        last = now;
        Intent back = new Intent(this, MainActivity.class)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT | Intent.FLAG_ACTIVITY_SINGLE_TOP)
            .putExtra("blocked", pkg);
        startActivity(back);
    }

    @Override
    public void onInterrupt() {
        // لا شيء يُقاطع: الخدمة لا تتحدث ولا تعرض شيئاً
    }
}
