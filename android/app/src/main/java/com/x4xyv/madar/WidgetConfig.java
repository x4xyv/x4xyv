package com.x4xyv.madar;

import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.content.Intent;
import android.content.res.ColorStateList;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.Switch;
import android.widget.TextView;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * إعداد ودجت مدار: ما يظهر فيه، وترتيبه بالسحب، وألوانه، مع معاينة حية للودجت نفسه.
 * يفتح عند إضافة الودجت، ومن «إعداد الودجت» بعد ذلك. الحجم يُختار من قائمة الودجت في الهاتف.
 */
public class WidgetConfig extends Activity {

    private static final String[][] ITEMS = {
        { "live", "الجلسة الجارية", "تظهر حين تدرس فقط. في «ادرس حتى…» ما درسته، لا ما بقي" },
        { "ring", "حلقة هدف اليوم", "كم أنجزت من هدفك اليومي" },
        { "hours", "ساعات اليوم", "مجموع دراستك اليوم" },
        { "exam", "الامتحان القادم", "من جدول امتحاناتك، ولمسة تبدأ جلسة لمادته" },
        { "streak", "الأيام المتتالية", "سلسلة أيام دراستك" },
        { "start", "زر «ابدأ جلسة»", "يفتح تجهيز الجلسة مباشرة" },
    };
    private static final String[][] THEMES = { { "app", "ثيم التطبيق" }, { "light", "فاتح" }, { "dark", "داكن" }, { "clear", "شفاف" } };

    private int id = AppWidgetManager.INVALID_APPWIDGET_ID, size;
    private int bg, s1, ink, mut, acc, onAcc;
    private LinearLayout list, themes;
    private FrameLayout preview;
    private final Set<String> off = new HashSet<>();
    private String theme;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        requestWindowFeature(Window.FEATURE_NO_TITLE);
        Bundle x = getIntent() == null ? null : getIntent().getExtras();
        if (x != null) {
            id = x.getInt(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID);
        }
        // الرجوع دون حفظ لا يضيف الودجت أول مرة
        setResult(RESULT_CANCELED, new Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id));
        if (id == AppWidgetManager.INVALID_APPWIDGET_ID) {
            finish();
            return;
        }
        size = Widgets.sizeOf(this, id);
        off.addAll(Widgets.off(this, id));
        theme = Widgets.theme(this, id);
        int[] k = Widgets.colors(Widgets.data(this), "app");
        bg = k[0];
        ink = k[1];
        mut = k[2];
        acc = k[3];
        onAcc = k[4];
        s1 = blend(bg, ink, 0.08f);
        getWindow().setStatusBarColor(bg);
        getWindow().setNavigationBarColor(bg);
        setContentView(build());
        drawPreview();
    }

    private int dp(float v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }

    private static int blend(int a, int b, float f) {
        int r = Math.round(((a >> 16) & 255) * (1 - f) + ((b >> 16) & 255) * f);
        int g = Math.round(((a >> 8) & 255) * (1 - f) + ((b >> 8) & 255) * f);
        int bl = Math.round((a & 255) * (1 - f) + (b & 255) * f);
        return 0xFF000000 | (r << 16) | (g << 8) | bl;
    }

    private GradientDrawable round(int color, float r) {
        GradientDrawable d = new GradientDrawable();
        d.setColor(color);
        d.setCornerRadius(dp(r));
        return d;
    }

    private TextView text(String s, float sp, int color, boolean bold) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(sp);
        t.setTextColor(color);
        t.setTextAlignment(View.TEXT_ALIGNMENT_VIEW_START);
        if (bold) {
            t.setTypeface(Typeface.create("sans-serif-medium", Typeface.BOLD));
        }
        return t;
    }

    private View build() {
        ScrollView sv = new ScrollView(this);
        sv.setBackgroundColor(bg);
        sv.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setPadding(dp(20), dp(28), dp(20), dp(24));
        sv.addView(root);

        root.addView(text("ودجت مدار", 22, ink, true));
        TextView sub = text(new String[] { "الحجم الصغير يعرض أول عنصرين", "الحجم المتوسط يعرض أول ثلاثة عناصر", "الحجم الكبير يعرض كل ما تختاره" }[size]
            + ". اختر ما يظهر، ورتّبه بسحب ☰.", 13.5f, mut, false);
        sub.setPadding(0, dp(4), 0, dp(14));
        root.addView(sub);

        preview = new FrameLayout(this);
        preview.setBackground(round(s1, 22));
        preview.setPadding(dp(14), dp(14), dp(14), dp(14));
        root.addView(preview, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(new int[] { 150, 150, 300 }[size])));

        root.addView(head("العناصر"));
        list = new LinearLayout(this);
        list.setOrientation(LinearLayout.VERTICAL);
        list.setBackground(round(s1, 18));
        root.addView(list);
        for (String k : Widgets.order(this, id)) {
            for (String[] it : ITEMS) {
                if (it[0].equals(k)) {
                    list.addView(item(it));
                }
            }
        }

        root.addView(head("الألوان"));
        themes = new LinearLayout(this);
        themes.setOrientation(LinearLayout.HORIZONTAL);
        root.addView(themes);
        for (String[] t : THEMES) {
            TextView c = text(t[1], 13.5f, ink, false);
            c.setTag(t[0]);
            c.setGravity(Gravity.CENTER);
            c.setPadding(dp(6), dp(10), dp(6), dp(10));
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1);
            lp.setMarginEnd(dp(6));
            c.setOnClickListener(v -> {
                theme = (String) v.getTag();
                paintThemes();
                drawPreview();
            });
            themes.addView(c, lp);
        }
        paintThemes();

        TextView save = text("حفظ", 16, onAcc, true);
        save.setGravity(Gravity.CENTER);
        save.setBackground(round(acc, 14));
        save.setPadding(0, dp(14), 0, dp(14));
        LinearLayout.LayoutParams sp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        sp.topMargin = dp(22);
        save.setOnClickListener(v -> done());
        root.addView(save, sp);
        return sv;
    }

    private TextView head(String s) {
        TextView t = text(s, 14, mut, true);
        t.setPadding(dp(4), dp(20), dp(4), dp(8));
        return t;
    }

    private void paintThemes() {
        for (int i = 0; i < themes.getChildCount(); i++) {
            TextView c = (TextView) themes.getChildAt(i);
            boolean on = theme.equals(c.getTag());
            c.setBackground(round(on ? acc : s1, 12));
            c.setTextColor(on ? onAcc : ink);
            c.setSelected(on);
        }
    }

    /** سطر عنصر: مقبض السحب، الاسم والشرح، ومفتاح الإظهار */
    private View item(String[] it) {
        LinearLayout row = new LinearLayout(this);
        row.setTag(it[0]);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setGravity(Gravity.CENTER_VERTICAL);
        row.setPadding(dp(6), dp(8), dp(14), dp(8));
        row.setBackgroundColor(s1);

        TextView grip = text("☰", 20, mut, false);
        grip.setGravity(Gravity.CENTER);
        grip.setContentDescription("اسحب لتغيير ترتيب " + it[1]);
        row.addView(grip, new LinearLayout.LayoutParams(dp(44), dp(44)));
        grip.setOnTouchListener(new Drag(row));

        LinearLayout tx = new LinearLayout(this);
        tx.setOrientation(LinearLayout.VERTICAL);
        tx.addView(text(it[1], 15, ink, false));
        tx.addView(text(it[2], 12, mut, false));
        row.addView(tx, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));

        Switch sw = new Switch(this);
        sw.setChecked(!off.contains(it[0]));
        sw.setThumbTintList(new ColorStateList(new int[][] { { android.R.attr.state_checked }, {} }, new int[] { acc, mut }));
        sw.setTrackTintList(new ColorStateList(new int[][] { { android.R.attr.state_checked }, {} }, new int[] { blend(bg, acc, 0.5f), blend(bg, mut, 0.35f) }));
        sw.setContentDescription("إظهار " + it[1]);
        sw.setOnCheckedChangeListener((b, on) -> {
            if (on) {
                off.remove(it[0]);
            } else {
                off.add(it[0]);
            }
            drawPreview();
        });
        row.addView(sw);
        return row;
    }

    /** السحب: لا نزيل السطر المسحوب نفسه (يُلغى لمسه)، بل ننقل جاره إلى الجهة الأخرى منه. */
    private class Drag implements View.OnTouchListener {
        private final View row;
        private float y0;

        Drag(View row) {
            this.row = row;
        }

        @Override
        public boolean onTouch(View v, MotionEvent e) {
            switch (e.getActionMasked()) {
                case MotionEvent.ACTION_DOWN:
                    y0 = e.getRawY();
                    v.getParent().requestDisallowInterceptTouchEvent(true);
                    row.setElevation(dp(6));
                    row.setBackgroundColor(blend(s1, ink, 0.06f));
                    return true;
                case MotionEvent.ACTION_MOVE: {
                    float dy = e.getRawY() - y0;
                    int i = list.indexOfChild(row);
                    if (dy > 0 && i < list.getChildCount() - 1) {
                        View n = list.getChildAt(i + 1);
                        if (dy > n.getHeight() / 2f) {
                            list.removeView(n);
                            list.addView(n, i);
                            y0 += n.getHeight();
                            dy -= n.getHeight();
                        }
                    } else if (dy < 0 && i > 0) {
                        View p = list.getChildAt(i - 1);
                        if (-dy > p.getHeight() / 2f) {
                            list.removeView(p);
                            list.addView(p, i);
                            y0 -= p.getHeight();
                            dy += p.getHeight();
                        }
                    }
                    float lo = -row.getTop(), hi = list.getHeight() - row.getBottom();
                    row.setTranslationY(Math.max(lo, Math.min(hi, dy)));
                    return true;
                }
                case MotionEvent.ACTION_UP:
                case MotionEvent.ACTION_CANCEL:
                    row.animate().translationY(0).setDuration(120).start();
                    row.setElevation(0);
                    row.setBackgroundColor(s1);
                    drawPreview();
                    return true;
                default:
                    return false;
            }
        }
    }

    private List<String> order() {
        List<String> o = new ArrayList<>();
        for (int i = 0; i < list.getChildCount(); i++) {
            o.add((String) list.getChildAt(i).getTag());
        }
        return o;
    }

    /** الودجت نفسه كما سيظهر، من البيانات الحالية */
    private void drawPreview() {
        if (preview == null || list == null) {
            return;
        }
        preview.removeAllViews();
        try {
            View v = Widgets.build(this, id, size, order(), off, theme).apply(this, preview);
            int w = size == Widgets.SMALL ? dp(170) : ViewGroup.LayoutParams.MATCH_PARENT;
            preview.addView(v, new FrameLayout.LayoutParams(w, ViewGroup.LayoutParams.MATCH_PARENT, Gravity.CENTER));
            if ("clear".equals(theme)) {
                preview.setBackground(round(0xFF3A4A5E, 22)); // الشفاف يُرى فوق خلفية تشبه شاشة الهاتف
            } else {
                preview.setBackground(round(s1, 22));
            }
        } catch (Exception e) {
            TextView t = text("افتح مدار مرة ليظهر تقدمك هنا", 13, mut, false);
            t.setGravity(Gravity.CENTER);
            preview.addView(t);
        }
    }

    private void done() {
        Widgets.save(this, id, order(), off, theme);
        Widgets.update(this, AppWidgetManager.getInstance(this), id, size);
        setResult(RESULT_OK, new Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id));
        finish();
    }
}
