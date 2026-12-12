package com.x4xyv.madar;

import android.accessibilityservice.AccessibilityService;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.SystemClock;
import android.view.accessibility.AccessibilityEvent;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashSet;
import java.util.Set;

/**
 * حجب التطبيقات أثناء جلسة التركيز العميق. يقرأ اسم حزمة التطبيق الذي صار أمام الطالب فقط،
 * ولا يقرأ محتوى الشاشة ولا ما يُكتب. إن كان التطبيق محجوباً ووقت الدراسة جارٍ يعيد مدار إلى الواجهة.
 * الواجهة تضبط الحجب من MadarPlugin.guard، والقيم في SharedPreferences حتى يعمل والتطبيق مغلق.
 * الحجب في أوقات الدراسة فقط (windows)، فتُفتح التطبيقات في الاستراحات وبعد نهاية الجلسة.
 */
public class FocusGuard extends AccessibilityService {

    static final String PREFS = "focus_guard";
    /** في الوضع الصارم: الإعدادات وإزالة التطبيقات، حتى لا يُوقف الحجب أو يُحذف مدار أثناء الدراسة. */
    static final Set<String> STRICT = new HashSet<>(Arrays.asList(
        "com.android.settings",
        "com.android.settings.intelligence",
        "com.google.android.packageinstaller",
        "com.android.packageinstaller",
        "com.miui.securitycenter",
        "com.samsung.android.packageinstaller"
    ));
    private long last;

    /** هل الآن ضمن وقت دراسة؟ بلا جدول (نسخة أقدم من الواجهة) يُحجب حتى until. */
    static boolean studying(SharedPreferences prefs, long now) {
        String w = prefs.getString("windows", "");
        if (w == null || w.isEmpty()) {
            return true;
        }
        for (String part : w.split(",")) {
            int i = part.indexOf(':');
            if (i <= 0) {
                continue;
            }
            try {
                long a = Long.parseLong(part.substring(0, i)), b = Long.parseLong(part.substring(i + 1));
                if (now >= a && now < b) {
                    return true;
                }
            } catch (NumberFormatException e) {
                // جزء تالف: يُتجاهل
            }
        }
        return false;
    }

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
        long wall = System.currentTimeMillis();
        // حد أمان: إن لم تُبلغ الواجهة بنهاية الجلسة لأي سبب، يتوقف الحجب وحده بعد وقتها
        if (wall > prefs.getLong("until", 0L)) {
            prefs.edit().putBoolean("on", false).apply();
            return;
        }
        if (!studying(prefs, wall)) {
            return;
        }
        Set<String> apps = prefs.getStringSet("apps", Collections.emptySet());
        boolean hit = (apps != null && apps.contains(pkg)) || (prefs.getBoolean("strict", false) && STRICT.contains(pkg));
        if (!hit) {
            return;
        }
        long now = SystemClock.elapsedRealtime();
        if (now - last < 600) {
            return;
        }
        last = now;
        // العودة إلى الشاشة الرئيسية أولاً تغلق التطبيق المحجوب فوراً، ثم يظهر مدار بصفحة الحجب
        performGlobalAction(GLOBAL_ACTION_HOME);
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
