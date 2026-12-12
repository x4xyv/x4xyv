package com.x4xyv.madar;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ActivityInfo;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.content.res.Configuration;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.ParcelFileDescriptor;
import android.print.PageRange;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.provider.Settings;
import android.view.WindowManager;
import androidx.activity.result.ActivityResult;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.firebase.FirebaseApp;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** ما تحتاجه الواجهة من الهاتف ولا توفره إضافات Capacitor الرسمية. تستدعيه public/js/native.js. */
@CapacitorPlugin(name = "Madar")
public class MadarPlugin extends Plugin {

    private Integer background;

    /** push = false إذا بُني التطبيق دون google-services.json، وعندها طلب رمز الإشعارات يوقف التطبيق. */
    @PluginMethod
    public void info(PluginCall call) {
        call.resolve(new JSObject().put("push", !FirebaseApp.getApps(getContext()).isEmpty()));
    }

    @PluginMethod
    public void awake(PluginCall call) {
        boolean on = call.getBoolean("on", false);
        getActivity().runOnUiThread(() -> {
            if (on) {
                getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            } else {
                getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            }
            call.resolve();
        });
    }

    @PluginMethod
    public void landscape(PluginCall call) {
        boolean on = call.getBoolean("on", false);
        getActivity().runOnUiThread(() -> {
            getActivity().setRequestedOrientation(
                on ? ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE : ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
            );
            call.resolve();
        });
    }

    /** لون ما خلف الواجهة: شريط الحالة في إصدارات WebView القديمة، والفراغ أثناء ظهور لوحة المفاتيح. */
    @PluginMethod
    public void paint(PluginCall call) {
        try {
            background = Color.parseColor(call.getString("color", ""));
        } catch (IllegalArgumentException e) {
            call.reject("color");
            return;
        }
        getActivity().runOnUiThread(this::repaint);
        call.resolve();
    }

    private void repaint() {
        if (background != null && getActivity() != null) {
            getActivity().getWindow().getDecorView().setBackgroundColor(background);
        }
    }

    @Override
    protected void handleOnConfigurationChanged(Configuration config) {
        super.handleOnConfigurationChanged(config);
        // Capacitor يعيد لون النافذة الأصلي عند تدوير الشاشة
        getActivity().getWindow().getDecorView().post(this::repaint);
    }

    // ---- حجب التطبيقات في التركيز العميق (FocusGuard) ----

    /**
     * on: الجلسة العميقة جارية. apps: حزم التطبيقات المحجوبة. until: وقت يتوقف بعده الحجب وحده.
     * windows: أوقات الدراسة [[بداية، نهاية]...] بساعة الهاتف، والحجب فيها فقط فتُفتح التطبيقات في الاستراحات.
     * strict: تُمنع معها الإعدادات وإزالة التطبيقات في أوقات الدراسة، حتى لا يُوقف الحجب.
     */
    @PluginMethod
    public void guard(PluginCall call) {
        Set<String> apps = new HashSet<>();
        JSArray list = call.getArray("apps", new JSArray());
        for (int i = 0; i < list.length(); i++) {
            String pkg = list.optString(i, "");
            if (!pkg.isEmpty()) {
                apps.add(pkg);
            }
        }
        boolean on = call.getBoolean("on", false);
        long until = call.getDouble("until", 0.0).longValue();
        SharedPreferences prefs = getContext().getSharedPreferences(FocusGuard.PREFS, Context.MODE_PRIVATE);
        StringBuilder windows = new StringBuilder();
        JSArray wl = call.getArray("windows", new JSArray());
        for (int i = 0; i < wl.length(); i++) {
            JSONArray w = wl.optJSONArray(i);
            if (w == null || w.length() < 2) {
                continue;
            }
            long a = w.optLong(0, 0L), b = w.optLong(1, 0L);
            if (b > a) {
                windows.append(windows.length() == 0 ? "" : ",").append(a).append(':').append(b);
            }
        }
        boolean strict = call.getBoolean("strict", false);
        prefs.edit().putBoolean("on", on && (!apps.isEmpty() || strict)).putStringSet("apps", apps).putLong("until", until)
            .putString("windows", windows.toString()).putBoolean("strict", strict).apply();
        call.resolve(new JSObject().put("enabled", guardEnabled()));
    }

    /** هل فعّل الطالب خدمة الحجب في إعدادات إمكانية الوصول؟ */
    @PluginMethod
    public void guardStatus(PluginCall call) {
        call.resolve(new JSObject().put("enabled", guardEnabled()));
    }

    @PluginMethod
    public void guardSettings(PluginCall call) {
        try {
            getActivity().startActivity(new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS));
            call.resolve();
        } catch (ActivityNotFoundException e) {
            call.reject("إعدادات إمكانية الوصول غير متاحة في هذا الهاتف.", "NO_APP");
        }
    }

    private boolean guardEnabled() {
        String on = Settings.Secure.getString(getContext().getContentResolver(), Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES);
        ComponentName me = new ComponentName(getContext(), FocusGuard.class);
        return on != null && (on.contains(me.flattenToString()) || on.contains(me.flattenToShortString()));
    }

    /** التطبيقات المثبتة التي تظهر في قائمة التطبيقات، ليختار الطالب ما يحجبه. */
    @PluginMethod
    public void apps(PluginCall call) {
        execute(() -> {
            PackageManager pm = getContext().getPackageManager();
            Intent main = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);
            List<ResolveInfo> found = pm.queryIntentActivities(main, 0);
            Set<String> seen = new HashSet<>();
            List<JSONObject> rows = new ArrayList<>();
            for (ResolveInfo r : found) {
                String pkg = r.activityInfo.packageName;
                if (pkg.equals(getContext().getPackageName()) || !seen.add(pkg)) {
                    continue;
                }
                try {
                    rows.add(new JSONObject().put("pkg", pkg).put("label", String.valueOf(r.loadLabel(pm))));
                } catch (JSONException e) {
                    // يُتخطى
                }
            }
            rows.sort((a, b) -> a.optString("label").compareToIgnoreCase(b.optString("label")));
            JSArray out = new JSArray();
            for (JSONObject row : rows) {
                out.put(row);
            }
            call.resolve(new JSObject().put("apps", out));
        });
    }

    /** صفحة إشعارات التطبيق في إعدادات الهاتف. */
    @PluginMethod
    public void settings(PluginCall call) {
        Intent page = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getContext().getPackageName());
        getActivity().startActivity(page);
        call.resolve();
    }

    /** يفتح ملفاً من مجلد التطبيق المؤقت بالبرنامج الذي يختاره الطالب. */
    @PluginMethod
    public void open(PluginCall call) {
        File file = cached(call);
        if (file == null) {
            return;
        }
        Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", file);
        Intent view = new Intent(Intent.ACTION_VIEW)
            .setDataAndType(uri, call.getString("type", "application/octet-stream"))
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        try {
            getActivity().startActivity(view);
            call.resolve();
        } catch (ActivityNotFoundException e) {
            call.reject("لا يوجد برنامج يفتح هذا الملف.", "NO_APP");
        }
    }

    /** نافذة «حفظ باسم» من أندرويد، فلا يحتاج التطبيق إذن التخزين. */
    @PluginMethod
    public void save(PluginCall call) {
        if (cached(call) == null) {
            return;
        }
        Intent pick = new Intent(Intent.ACTION_CREATE_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType(call.getString("type", "application/octet-stream"))
            .putExtra(Intent.EXTRA_TITLE, call.getString("name", "madar"));
        try {
            startActivityForResult(call, pick, "saved");
        } catch (ActivityNotFoundException e) {
            call.reject("لا يوجد مدير ملفات في هذا الهاتف.", "NO_APP");
        }
    }

    @ActivityCallback
    private void saved(PluginCall call, ActivityResult result) {
        if (call == null) {
            return;
        }
        Uri to = result.getResultCode() == Activity.RESULT_OK && result.getData() != null ? result.getData().getData() : null;
        if (to == null) {
            call.resolve(new JSObject().put("saved", false));
            return;
        }
        File file = cached(call);
        if (file == null) {
            return;
        }
        execute(() -> {
            try (InputStream in = new FileInputStream(file); OutputStream out = getContext().getContentResolver().openOutputStream(to)) {
                byte[] part = new byte[65536];
                for (int n = in.read(part); n > 0; n = in.read(part)) {
                    out.write(part, 0, n);
                }
            } catch (IOException | RuntimeException e) {
                call.reject("تعذر حفظ الملف.", "WRITE", e);
                return;
            }
            call.resolve(new JSObject().put("saved", true));
        });
    }

    /** لا نقبل إلا ملفاً كتبته الواجهة في مجلد التطبيق المؤقت. */
    private File cached(PluginCall call) {
        try {
            String path = Uri.parse(call.getString("uri", "")).getPath();
            File file = new File(path == null ? "" : path).getCanonicalFile();
            if (file.isFile() && file.getPath().startsWith(getContext().getCacheDir().getCanonicalPath() + File.separator)) {
                return file;
            }
        } catch (IOException e) {
            // يُرفض الطلب أدناه
        }
        call.reject("الملف غير موجود.", "NO_FILE");
        return null;
    }

    /** يطبع الصفحة كما هي الآن، ويعود بعد إغلاق نافذة الطباعة لأن المعاينة تعيد رسم الصفحة. */
    @PluginMethod
    public void print(PluginCall call) {
        String name = call.getString("name", "madar");
        PrintAttributes.MediaSize a4 = PrintAttributes.MediaSize.ISO_A4;
        PrintAttributes paper = new PrintAttributes.Builder()
            .setMediaSize(call.getBoolean("wide", false) ? a4.asLandscape() : a4)
            .build();
        getActivity().runOnUiThread(() -> {
            PrintManager printer = (PrintManager) getActivity().getSystemService(Context.PRINT_SERVICE);
            if (printer == null) {
                call.reject("الطباعة غير متاحة في هذا الهاتف.", "NO_APP");
                return;
            }
            PrintDocumentAdapter page = getBridge().getWebView().createPrintDocumentAdapter(name);
            printer.print(name, new UntilClosed(page, call::resolve), paper);
        });
    }

    private static final class UntilClosed extends PrintDocumentAdapter {

        private final PrintDocumentAdapter page;
        private final Runnable closed;

        UntilClosed(PrintDocumentAdapter page, Runnable closed) {
            this.page = page;
            this.closed = closed;
        }

        @Override
        public void onStart() {
            page.onStart();
        }

        @Override
        public void onLayout(PrintAttributes old, PrintAttributes now, CancellationSignal stop, LayoutResultCallback done, Bundle extras) {
            page.onLayout(old, now, stop, done, extras);
        }

        @Override
        public void onWrite(PageRange[] pages, ParcelFileDescriptor to, CancellationSignal stop, WriteResultCallback done) {
            page.onWrite(pages, to, stop, done);
        }

        @Override
        public void onFinish() {
            page.onFinish();
            closed.run();
        }
    }
}
