package com.x4xyv.madar;

import android.accessibilityservice.AccessibilityService;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.PixelFormat;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.WindowManager;
import android.view.accessibility.AccessibilityEvent;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashSet;
import java.util.Set;

/**
 * حجب التطبيقات أثناء جلسة التركيز العميق. يقرأ اسم حزمة التطبيق الذي صار أمام الطالب فقط،
 * ولا يقرأ محتوى الشاشة ولا ما يُكتب.
 *
 * إن فُتح تطبيق محجوب في وقت الدراسة تعرض الخدمة نفسها شاشة مدار فوقه فوراً، بنافذة
 * TYPE_ACCESSIBILITY_OVERLAY تغطي الشاشة كلها. هذه النافذة لا تحتاج إذناً آخر، ولا تعتمد على
 * فتح مدار من الخلفية، وهو ما تمنعه هواتف كثيرة. وتُرسل الخدمة التطبيق المحجوب إلى الخلفية تحتها.
 *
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
    private static final int NIGHT = 0xFF172029, SAND = 0xFFF4EFE6, GREEN = 0xFF3DFF8B, MUTED = 0xFFA9B4BE;

    /** الخدمة الجارية في هذه العملية، أو null إن أوقفها النظام. تقرأها MadarPlugin.focusCheck. */
    static volatile FocusGuard running;

    private final Handler ui = new Handler(Looper.getMainLooper());
    private View shield;
    private long last;

    /** هل الآن ضمن وقت دراسة؟ بلا جدول (نسخة أقدم من الواجهة) يُحجب حتى until. */
    static boolean studying(SharedPreferences prefs, long now) {
        return windowEnd(prefs, now) > 0;
    }

    /** نهاية وقت الدراسة الجاري، أو 0 خارج أوقات الدراسة. */
    static long windowEnd(SharedPreferences prefs, long now) {
        String w = prefs.getString("windows", "");
        if (w == null || w.isEmpty()) {
            return prefs.getLong("until", 0L);
        }
        for (String part : w.split(",")) {
            int i = part.indexOf(':');
            if (i <= 0) {
                continue;
            }
            try {
                long a = Long.parseLong(part.substring(0, i)), b = Long.parseLong(part.substring(i + 1));
                if (now >= a && now < b) {
                    return b;
                }
            } catch (NumberFormatException e) {
                // جزء تالف: يُتجاهل
            }
        }
        return 0L;
    }

    /** هل جلسة تركيز عميق جارية الآن (أي وقت منها، دراسة أو استراحة)؟ */
    static boolean sessionOn(SharedPreferences prefs) {
        return prefs.getBoolean("on", false) && System.currentTimeMillis() < prefs.getLong("until", 0L);
    }

    @Override
    protected void onServiceConnected() {
        super.onServiceConnected();
        running = this;
        getSharedPreferences(PREFS, MODE_PRIVATE).edit().putLong("connected", System.currentTimeMillis()).apply();
    }

    @Override
    public boolean onUnbind(Intent intent) {
        stopped();
        return super.onUnbind(intent);
    }

    @Override
    public void onDestroy() {
        stopped();
        super.onDestroy();
    }

    /** أوقف النظام الخدمة أو أطفأها الطالب: إن كانت جلسة عميقة جارية يصله تنبيه فوراً. */
    private void stopped() {
        if (running == this) {
            running = null;
        }
        hide();
        if (sessionOn(getSharedPreferences(PREFS, MODE_PRIVATE))) {
            Notices.guardLost(this);
        }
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
            hide();
            return;
        }
        long wall = System.currentTimeMillis();
        // حد أمان: إن لم تُبلغ الواجهة بنهاية الجلسة لأي سبب، يتوقف الحجب وحده بعد وقتها
        if (wall > prefs.getLong("until", 0L)) {
            prefs.edit().putBoolean("on", false).apply();
            hide();
            return;
        }
        long end = windowEnd(prefs, wall);
        if (end <= 0) {
            hide();
            return;
        }
        Set<String> apps = prefs.getStringSet("apps", Collections.emptySet());
        boolean hit = (apps != null && apps.contains(pkg)) || (prefs.getBoolean("strict", false) && STRICT.contains(pkg));
        if (!hit) {
            return;
        }
        long now = SystemClock.elapsedRealtime();
        if (shield != null && now - last < 600) {
            return;
        }
        last = now;
        show(pkg, end);
        // يرجع التطبيق المحجوب إلى الخلفية تحت الشاشة، فيتوقف ما يعرضه من فيديو أو صوت
        performGlobalAction(GLOBAL_ACTION_HOME);
    }

    /** الواجهة أوقفت الجلسة أو غيّرتها: تُزال الشاشة إن لم يعد الحجب قائماً. */
    void refresh() {
        ui.post(() -> {
            SharedPreferences prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
            if (!prefs.getBoolean("on", false) || windowEnd(prefs, System.currentTimeMillis()) <= 0) {
                hide();
            }
        });
    }

    private int dp(float v) {
        return Math.round(TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics()));
    }

    private String labelOf(String pkg) {
        try {
            return getPackageManager().getApplicationLabel(getPackageManager().getApplicationInfo(pkg, 0)).toString();
        } catch (Exception e) {
            return "";
        }
    }

    /** شاشة مدار فوق التطبيق المحجوب. تبقى حتى يضغط «عد إلى مدار» أو ينتهي وقت الدراسة. */
    private void show(String pkg, long end) {
        WindowManager wm = (WindowManager) getSystemService(WINDOW_SERVICE);
        if (wm == null) {
            back(pkg);
            return;
        }
        ui.removeCallbacksAndMessages(null);
        if (shield == null) {
            shield = build(pkg);
            WindowManager.LayoutParams lp = new WindowManager.LayoutParams(
                WindowManager.LayoutParams.MATCH_PARENT,
                WindowManager.LayoutParams.MATCH_PARENT,
                WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
                WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
                PixelFormat.OPAQUE
            );
            lp.gravity = Gravity.TOP | Gravity.START;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            }
            try {
                wm.addView(shield, lp);
            } catch (RuntimeException e) {
                // نافذة الخدمة رُفضت لأي سبب: يبقى الطريق القديم، العودة إلى مدار
                shield = null;
                back(pkg);
                return;
            }
        } else {
            TextView sub = shield.findViewWithTag("sub");
            if (sub != null) {
                sub.setText(subText(pkg));
            }
            shield.setTag(pkg);
        }
        // تُزال الشاشة وحدها حين يبدأ وقت الاستراحة أو تنتهي الجلسة
        ui.postDelayed(this::hide, Math.max(1000L, end - System.currentTimeMillis()));
    }

    private String subText(String pkg) {
        String name = labelOf(pkg);
        return (name.isEmpty() ? "هذا التطبيق" : name) + " مقفل في وقت الدراسة، ويُفتح في الاستراحة وبعد نهاية الجلسة.";
    }

    private View build(String pkg) {
        FrameLayout root = new FrameLayout(this) {
            @Override
            public boolean dispatchKeyEvent(KeyEvent event) {
                // زر الرجوع لا يزيل الشاشة: الخروج منها بزر «عد إلى مدار»
                if (event.getKeyCode() == KeyEvent.KEYCODE_BACK) {
                    return true;
                }
                return super.dispatchKeyEvent(event);
            }
        };
        root.setTag(pkg);
        root.setBackgroundColor(NIGHT);
        root.setClickable(true);
        root.setFocusable(true);
        root.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);

        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setGravity(Gravity.CENTER_HORIZONTAL);
        col.setPadding(dp(32), dp(24), dp(32), dp(24));

        ImageView logo = new ImageView(this);
        logo.setImageResource(R.mipmap.ic_launcher);
        col.addView(logo, new LinearLayout.LayoutParams(dp(76), dp(76)));

        TextView title = new TextView(this);
        title.setText("هذا التطبيق محظور حتى نهاية جلستك");
        title.setTextColor(SAND);
        title.setTextSize(TypedValue.COMPLEX_UNIT_SP, 22);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        title.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams tp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        tp.topMargin = dp(28);
        col.addView(title, tp);

        TextView sub = new TextView(this);
        sub.setTag("sub");
        sub.setText(subText(pkg));
        sub.setTextColor(MUTED);
        sub.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15);
        sub.setGravity(Gravity.CENTER);
        sub.setLineSpacing(0, 1.25f);
        LinearLayout.LayoutParams sp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        sp.topMargin = dp(12);
        col.addView(sub, sp);

        Button go = new Button(this);
        go.setText("عد إلى مدار");
        go.setAllCaps(false);
        go.setTextColor(NIGHT);
        go.setTextSize(TypedValue.COMPLEX_UNIT_SP, 17);
        go.setTypeface(Typeface.DEFAULT_BOLD);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(GREEN);
        bg.setCornerRadius(dp(14));
        go.setBackground(bg);
        go.setOnClickListener(v -> {
            String from = String.valueOf(root.getTag());
            back(from);
            // تبقى الشاشة لحظة حتى يظهر مدار تحتها، فلا يرى الطالب التطبيق المحجوب بينهما
            ui.postDelayed(this::hide, 450);
        });
        LinearLayout.LayoutParams bp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(54));
        bp.topMargin = dp(36);
        col.addView(go, bp);

        FrameLayout.LayoutParams cp = new FrameLayout.LayoutParams(dp(420), FrameLayout.LayoutParams.WRAP_CONTENT, Gravity.CENTER);
        int w = getResources().getDisplayMetrics().widthPixels;
        if (w < dp(420)) {
            cp.width = FrameLayout.LayoutParams.MATCH_PARENT;
        }
        root.addView(col, cp);
        return root;
    }

    private void hide() {
        ui.removeCallbacksAndMessages(null);
        if (shield == null) {
            return;
        }
        View v = shield;
        shield = null;
        try {
            ((WindowManager) getSystemService(WINDOW_SERVICE)).removeView(v);
        } catch (RuntimeException e) {
            // أُزيلت من قبل
        }
    }

    /** يفتح مدار على صفحة الجلسة. الخدمة المربوطة بالنظام مستثناة من منع الفتح من الخلفية. */
    private void back(String pkg) {
        Intent open = new Intent(this, MainActivity.class)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT | Intent.FLAG_ACTIVITY_SINGLE_TOP)
            .putExtra("blocked", pkg);
        try {
            startActivity(open);
        } catch (RuntimeException e) {
            // بعض الهواتف تمنعه دون إذن «النوافذ المنبثقة في الخلفية»
        }
    }

    @Override
    public void onInterrupt() {
        // لا شيء يُقاطع: الخدمة لا تتحدث
    }
}
