package com.x4xyv.madar;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.net.Uri;
import android.os.SystemClock;
import android.view.View;
import android.widget.RemoteViews;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Calendar;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.TimeZone;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * ودجت مدار (2.6): ما يرسمه الودجت بأحجامه الثلاثة.
 *
 * البيانات يكتبها التطبيق في SharedPreferences عبر MadarPlugin.widgetData كلما تغيرت (الساعات، الجلسة، الامتحانات، الثيم)،
 * وإعداد كل ودجت (العناصر وترتيبها والألوان) تكتبه WidgetConfig باسم رقم الودجت.
 * في جلسات «ادرس حتى…» والجلسات المفتوحة لا يظهر الوقت المتبقي، بل ما دُرس فقط، مثل بقية التطبيق.
 */
public final class Widgets {

    static final String PREFS = "madar_widget";
    static final String DATA = "data";
    /** العناصر بترتيبها الافتراضي */
    static final String[] KEYS = { "live", "ring", "hours", "exam", "streak", "start" };
    static final String[] THEMES = { "app", "light", "dark", "clear" };
    static final int SMALL = 0, MEDIUM = 1, LARGE = 2;
    /** كم عنصراً يتسع له كل حجم */
    private static final int[] FIT = { 2, 3, 6 };
    private static final String HOME = "https://x4xyv-b2abb.web.app";
    /** اليوم الدراسي يبدأ 12:00 ليلاً بتوقيت بغداد، مثل today() في التطبيق */
    private static final long SHIFT = 10_800_000L;

    private Widgets() {}

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static JSONObject data(Context c) {
        try {
            String s = prefs(c).getString(DATA, "");
            return s.isEmpty() ? null : new JSONObject(s);
        } catch (Exception e) {
            return null;
        }
    }

    // ─── إعداد كل ودجت ───────────────────────────────────────────────
    static List<String> order(Context c, int id) {
        List<String> out = new ArrayList<>();
        for (String k : prefs(c).getString("order_" + id, String.join(",", KEYS)).split(",")) {
            if (Arrays.asList(KEYS).contains(k) && !out.contains(k)) {
                out.add(k);
            }
        }
        for (String k : KEYS) {
            if (!out.contains(k)) {
                out.add(k); // عنصر أضيف في نسخة أحدث
            }
        }
        return out;
    }

    static Set<String> off(Context c, int id) {
        String s = prefs(c).getString("off_" + id, "");
        return s.isEmpty() ? new HashSet<>() : new HashSet<>(Arrays.asList(s.split(",")));
    }

    static String theme(Context c, int id) {
        String t = prefs(c).getString("theme_" + id, "app");
        return Arrays.asList(THEMES).contains(t) ? t : "app";
    }

    static void save(Context c, int id, List<String> order, Set<String> off, String theme) {
        prefs(c).edit().putString("order_" + id, String.join(",", order)).putString("off_" + id, String.join(",", off)).putString("theme_" + id, theme).apply();
    }

    static void forget(Context c, int[] ids) {
        SharedPreferences.Editor e = prefs(c).edit();
        for (int id : ids) {
            e.remove("order_" + id).remove("off_" + id).remove("theme_" + id);
        }
        e.apply();
    }

    // ─── التحديث ──────────────────────────────────────────────────────
    static final Class<?>[] PROVIDERS = { WidgetSmall.class, WidgetMedium.class, WidgetLarge.class };

    static int sizeOf(Context c, int id) {
        try {
            String k = AppWidgetManager.getInstance(c).getAppWidgetInfo(id).provider.getClassName();
            return k.endsWith("Large") ? LARGE : k.endsWith("Medium") ? MEDIUM : SMALL;
        } catch (Exception e) {
            return MEDIUM;
        }
    }

    /** كل الودجت على الشاشة، بعد أن كتب التطبيق بيانات جديدة */
    static int refresh(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        int n = 0;
        for (int s = 0; s < PROVIDERS.length; s++) {
            for (int id : m.getAppWidgetIds(new ComponentName(c, PROVIDERS[s]))) {
                update(c, m, id, s);
                n++;
            }
        }
        return n;
    }

    static void update(Context c, AppWidgetManager m, int id, int size) {
        try {
            m.updateAppWidget(id, build(c, id, size, order(c, id), off(c, id), theme(c, id)));
        } catch (Exception e) {
            // ودجت حُذف أثناء التحديث
        }
    }

    // ─── الألوان ──────────────────────────────────────────────────────
    /** bg، ink، mut، acc، onAcc، track، والشفافية */
    static int[] colors(JSONObject d, String theme) {
        JSONObject k = d == null ? null : d.optJSONObject("c");
        int acc = parse(k, "acc", 0xFF3DFF8B);
        switch (theme) {
            case "light":
                return new int[] { 0xFFFFFFFF, 0xFF14181F, 0xFF667180, darker(acc), onColor(darker(acc)), 0x2214181F, 255 };
            case "dark":
                return new int[] { 0xFF161B22, 0xFFF2F4F7, 0xFF8B95A1, acc, onColor(acc), 0x33FFFFFF, 255 };
            case "clear":
                return new int[] { 0xFF000000, 0xFFFFFFFF, 0xDDFFFFFF, acc, onColor(acc), 0x44FFFFFF, 0 };
            default:
                int bg = parse(k, "bg", 0xFF202833);
                return new int[] { bg, parse(k, "ink", 0xFFF2F5F8), parse(k, "mut", 0xFFB3BBC5), acc, onColor(acc), (parse(k, "ink", 0xFFF2F5F8) & 0x00FFFFFF) | 0x30000000, 255 };
        }
    }

    private static int parse(JSONObject k, String key, int def) {
        try {
            String s = k == null ? "" : k.optString(key, "").trim();
            return s.isEmpty() ? def : Color.parseColor(s);
        } catch (Exception e) {
            return def;
        }
    }

    /** لون الثيم الفاتح يحتاج تعميقاً حتى يُقرأ على الأبيض */
    private static int darker(int c) {
        float[] h = new float[3];
        Color.colorToHSV(c, h);
        if (lum(c) > 0.55) {
            h[2] = Math.min(h[2], 0.62f);
        }
        return Color.HSVToColor(h);
    }

    private static double lum(int c) {
        return (0.2126 * Color.red(c) + 0.7152 * Color.green(c) + 0.0722 * Color.blue(c)) / 255.0;
    }

    static int onColor(int c) {
        return lum(c) > 0.55 ? 0xFF0C1F14 : 0xFFFFFFFF;
    }

    // ─── البناء ───────────────────────────────────────────────────────
    static long dayNow() {
        return (System.currentTimeMillis() + SHIFT) / 86_400_000L;
    }

    static RemoteViews build(Context c, int id, int size, List<String> order, Set<String> off, String theme) {
        JSONObject d = data(c);
        if (d == null) {
            RemoteViews e = new RemoteViews(c.getPackageName(), R.layout.w_loading);
            e.setOnClickPendingIntent(R.id.e_text, open(c, id, 0, "#/"));
            return e;
        }
        int[] k = colors(d, theme);
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget);
        v.setInt(R.id.w_bg, "setColorFilter", k[0]);
        v.setInt(R.id.w_bg, "setImageAlpha", k[6]);
        v.removeAllViews(R.id.w_box);
        v.setOnClickPendingIntent(R.id.w_root, open(c, id, 0, "#/"));
        long day = dayNow(), stale = day - d.optLong("day", day);
        long today = stale == 0 ? d.optLong("today", 0) : 0;
        long goal = Math.max(60, d.optLong("goal", 10800));
        int n = 0, fit = FIT[Math.max(0, Math.min(2, size))];
        for (String key : order) {
            if (n >= fit || off.contains(key)) {
                continue;
            }
            RemoteViews row = element(c, id, key, d, k, today, goal, stale);
            if (row != null) {
                v.addView(R.id.w_box, row);
                n++;
            }
        }
        if (n == 0) {
            v.addView(R.id.w_box, row(c, k, ring(c, k, today, goal), "مدار", "اختر عناصر الودجت من إعداده", open(c, id, 1, "#/")));
        }
        return v;
    }

    private static RemoteViews element(Context c, int id, String key, JSONObject d, int[] k, long today, long goal, long stale) {
        switch (key) {
            case "live": {
                JSONObject l = d.optJSONObject("live");
                return l == null || stale > 1 ? null : live(c, id, l, k);
            }
            case "ring": {
                String v = today >= goal ? "أنجزت هدف اليوم" : hm(today) + " من " + hm(goal);
                return row(c, k, ring(c, k, today, goal), "هدف اليوم", v, open(c, id, 2, "#/"));
            }
            case "hours":
                return row(c, k, glyph(c, k, 'h'), "ساعات اليوم", today > 0 ? hm(today) : "لم تبدأ بعد", open(c, id, 3, "#/stats"));
            case "exam": {
                JSONArray a = d.optJSONArray("exams");
                if (a == null) {
                    return null;
                }
                String td = ymd(0);
                for (int i = 0; i < a.length(); i++) {
                    JSONObject x = a.optJSONObject(i);
                    String date = x == null ? "" : x.optString("d", "");
                    if (date.compareTo(td) < 0) {
                        continue; // مضى
                    }
                    long left = daysBetween(td, date);
                    String when = left == 0 ? "اليوم" : left == 1 ? "غداً" : left == 2 ? "بعد يومين" : "بعد " + left + (left <= 10 ? " أيام" : " يوماً");
                    String subj = x.optString("s", "");
                    String hs = x.optLong("h", 0) > 0 ? " · درست لها " + hm(x.optLong("h", 0)) : "";
                    return row(c, k, glyph(c, k, 'e'), "الامتحان القادم · " + date.replace('-', '/'), subj + " · " + when + hs,
                        open(c, id, 4, "#/timer/subj/" + Uri.encode(subj)));
                }
                return null;
            }
            case "streak": {
                long s = d.optLong("streak", 0), last = d.optLong("lastDay", 0), day = dayNow();
                if (last > 0 && day - last > 1) {
                    s = 0; // انقطعت السلسلة منذ آخر مرة فُتح فيها التطبيق
                }
                String v = s == 0 ? "ابدأ سلسلة اليوم" : s == 1 ? "يوم واحد" : s == 2 ? "يومان" : s + (s <= 10 ? " أيام" : " يوماً");
                return row(c, k, glyph(c, k, 's'), "الأيام المتتالية", v, open(c, id, 5, "#/stats"));
            }
            case "start": {
                RemoteViews b = new RemoteViews(c.getPackageName(), R.layout.w_start);
                b.setInt(R.id.s_bg, "setColorFilter", k[3]);
                b.setTextViewText(R.id.s_text, "ابدأ جلسة");
                b.setTextColor(R.id.s_text, k[4]);
                b.setOnClickPendingIntent(R.id.s_root, open(c, id, 6, "#/timer"));
                return b;
            }
            default:
                return null;
        }
    }

    /** الجلسة الجارية. ادرس حتى… والمفتوحة: ما دُرس يعدّ صعوداً. المؤقت دون استراحات: ما بقي. مع الاستراحات: وقت النهاية. */
    private static RemoteViews live(Context c, int id, JSONObject l, int[] k) {
        RemoteViews r = new RemoteViews(c.getPackageName(), R.layout.w_live);
        r.setImageViewBitmap(R.id.l_icon, glyph(c, k, 'l'));
        r.setTextViewText(R.id.l_label, "تدرس الآن · " + l.optString("s", ""));
        r.setTextColor(R.id.l_label, k[2]);
        r.setTextColor(R.id.l_clock, k[1]);
        r.setTextColor(R.id.l_value, k[2]);
        r.setOnClickPendingIntent(R.id.l_root, open(c, id, 7, "#/timer"));
        long now = System.currentTimeMillis(), t0 = l.optLong("t0", now) + l.optLong("pm", 0);
        long plan = l.optLong("plan", 0) * 1000, wall = l.optLong("wall", 0) * 1000;
        boolean upward = l.optBoolean("my", false) || l.optBoolean("open", false);
        boolean cycles = l.optInt("w", 0) > 0 && l.optInt("b", 0) > 0;
        long boot = SystemClock.elapsedRealtime();
        if (l.optLong("p", 0) > 0) {
            stopped(r, "متوقفة مؤقتاً");
        } else if (upward) {
            long studied = Math.max(0, now - t0);
            r.setViewVisibility(R.id.l_clock, View.VISIBLE);
            r.setChronometerCountDown(R.id.l_clock, false);
            r.setChronometer(R.id.l_clock, boot - studied, null, true);
            r.setTextViewText(R.id.l_value, "درست");
        } else if (!cycles && plan > 0) {
            long left = t0 + plan - now;
            if (left <= 0) {
                stopped(r, "اكتملت، افتح مدار لحفظها");
            } else {
                r.setViewVisibility(R.id.l_clock, View.VISIBLE);
                r.setChronometerCountDown(R.id.l_clock, true);
                r.setChronometer(R.id.l_clock, boot + left, null, true);
                r.setTextViewText(R.id.l_value, "متبقية");
            }
        } else {
            long end = t0 + Math.max(wall, plan);
            stopped(r, end <= now ? "اكتملت، افتح مدار لحفظها" : "تنتهي " + clock(end));
        }
        return r;
    }

    private static void stopped(RemoteViews r, String text) {
        r.setViewVisibility(R.id.l_clock, View.GONE);
        r.setTextViewText(R.id.l_value, text);
    }

    private static RemoteViews row(Context c, int[] k, Bitmap icon, String label, String value, PendingIntent tap) {
        RemoteViews r = new RemoteViews(c.getPackageName(), R.layout.w_row);
        r.setImageViewBitmap(R.id.r_icon, icon);
        r.setTextViewText(R.id.r_label, label);
        r.setTextViewText(R.id.r_value, value);
        r.setTextColor(R.id.r_label, k[2]);
        r.setTextColor(R.id.r_value, k[1]);
        r.setOnClickPendingIntent(R.id.r_root, tap);
        return r;
    }

    static PendingIntent open(Context c, int id, int part, String hash) {
        Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(HOME + "/" + hash), c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return PendingIntent.getActivity(c, (id * 16 + part) & 0x0FFFFFFF, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    // ─── الرسم ────────────────────────────────────────────────────────
    private static int px(Context c, float dp) {
        return Math.round(dp * c.getResources().getDisplayMetrics().density);
    }

    /** حلقة هدف اليوم، ونسبته في وسطها */
    static Bitmap ring(Context c, int[] k, long today, long goal) {
        int s = px(c, 36);
        Bitmap b = Bitmap.createBitmap(s, s, Bitmap.Config.ARGB_8888);
        Canvas cv = new Canvas(b);
        float w = px(c, 4), pad = w / 2 + 1;
        RectF o = new RectF(pad, pad, s - pad, s - pad);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeWidth(w);
        p.setColor(k[5]);
        cv.drawOval(o, p);
        float f = Math.min(1f, today / (float) goal);
        if (f > 0) {
            p.setColor(k[3]);
            p.setStrokeCap(Paint.Cap.ROUND);
            cv.drawArc(o, -90, Math.max(4, 360 * f), false, p);
        }
        Paint t = new Paint(Paint.ANTI_ALIAS_FLAG);
        t.setColor(k[1]);
        t.setTextAlign(Paint.Align.CENTER);
        t.setTypeface(Typeface.create(Typeface.DEFAULT, Typeface.BOLD));
        t.setTextSize(px(c, 10));
        String pc = Math.round(f * 100) + "%";
        cv.drawText(pc, s / 2f, s / 2f - (t.descent() + t.ascent()) / 2, t);
        return b;
    }

    /** أيقونات بسيطة داخل دائرة بلون خفيف: h ساعة، e امتحان، s سلسلة، l جلسة جارية */
    static Bitmap glyph(Context c, int[] k, char kind) {
        int s = px(c, 36);
        Bitmap b = Bitmap.createBitmap(s, s, Bitmap.Config.ARGB_8888);
        Canvas cv = new Canvas(b);
        Paint bg = new Paint(Paint.ANTI_ALIAS_FLAG);
        bg.setColor(k[5]);
        cv.drawCircle(s / 2f, s / 2f, s / 2f, bg);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setColor(k[3]);
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeWidth(px(c, 1.8f));
        p.setStrokeCap(Paint.Cap.ROUND);
        p.setStrokeJoin(Paint.Join.ROUND);
        float m = s / 2f, r = s * 0.22f;
        switch (kind) {
            case 'h':
                cv.drawCircle(m, m, r, p);
                cv.drawLine(m, m, m, m - r * 0.6f, p);
                cv.drawLine(m, m, m + r * 0.45f, m + r * 0.2f, p);
                break;
            case 'e': {
                RectF o = new RectF(m - r * 0.8f, m - r, m + r * 0.8f, m + r);
                cv.drawRoundRect(o, r * 0.2f, r * 0.2f, p);
                cv.drawLine(m - r * 0.4f, m - r * 0.35f, m + r * 0.4f, m - r * 0.35f, p);
                cv.drawLine(m - r * 0.4f, m + r * 0.05f, m + r * 0.4f, m + r * 0.05f, p);
                cv.drawLine(m - r * 0.4f, m + r * 0.45f, m + r * 0.1f, m + r * 0.45f, p);
                break;
            }
            case 's': {
                Path f = new Path();
                f.moveTo(m, m - r * 1.1f);
                f.cubicTo(m + r * 1.1f, m - r * 0.1f, m + r * 0.9f, m + r * 1.05f, m, m + r * 1.05f);
                f.cubicTo(m - r * 0.9f, m + r * 1.05f, m - r * 1.0f, m + r * 0.1f, m - r * 0.35f, m - r * 0.35f);
                f.cubicTo(m - r * 0.25f, m + r * 0.05f, m, m + r * 0.1f, m, m - r * 1.1f);
                cv.drawPath(f, p);
                break;
            }
            default: {
                Paint dot = new Paint(Paint.ANTI_ALIAS_FLAG);
                dot.setColor(k[3]);
                cv.drawCircle(m, m, r * 0.55f, dot);
                p.setAlpha(110);
                cv.drawCircle(m, m, r * 1.05f, p);
            }
        }
        return b;
    }

    // ─── الوقت ────────────────────────────────────────────────────────
    /** 2س 15د بالأرقام الإنجليزية، مثل التطبيق */
    static String hm(long sec) {
        long h = sec / 3600, m = (sec % 3600) / 60;
        if (h == 0) {
            return m + "د";
        }
        return m == 0 ? h + "س" : h + "س " + m + "د";
    }

    private static String clock(long ms) {
        Calendar k = Calendar.getInstance();
        k.setTimeInMillis(ms);
        int h = k.get(Calendar.HOUR), m = k.get(Calendar.MINUTE);
        return String.format(Locale.US, "%d:%02d %s", h == 0 ? 12 : h, m, k.get(Calendar.AM_PM) == Calendar.AM ? "ص" : "م");
    }

    /** تاريخ اليوم بتوقيت بغداد بعد إزاحة أيام: 2026-12-15 */
    static String ymd(int plus) {
        Calendar k = Calendar.getInstance(TimeZone.getTimeZone("Asia/Baghdad"));
        k.add(Calendar.DAY_OF_MONTH, plus);
        return String.format(Locale.US, "%04d-%02d-%02d", k.get(Calendar.YEAR), k.get(Calendar.MONTH) + 1, k.get(Calendar.DAY_OF_MONTH));
    }

    private static long daysBetween(String a, String b) {
        try {
            return Math.round((utc(b) - utc(a)) / 86_400_000.0);
        } catch (Exception e) {
            return 0;
        }
    }

    private static long utc(String s) {
        String[] p = s.split("-");
        Calendar k = Calendar.getInstance(TimeZone.getTimeZone("UTC"));
        k.clear();
        k.set(Integer.parseInt(p[0]), Integer.parseInt(p[1]) - 1, Integer.parseInt(p[2]));
        return k.getTimeInMillis();
    }
}
