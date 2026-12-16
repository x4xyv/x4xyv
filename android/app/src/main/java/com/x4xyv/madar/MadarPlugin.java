package com.x4xyv.madar;

import android.app.Activity;
import android.app.AppOpsManager;
import android.content.ActivityNotFoundException;
import android.content.ComponentName;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ActivityInfo;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.content.res.Configuration;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.CancellationSignal;
import android.os.ParcelFileDescriptor;
import android.os.PowerManager;
import android.print.PageRange;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.provider.Settings;
import android.view.WindowManager;
import androidx.activity.result.ActivityResult;
import androidx.core.app.NotificationManagerCompat;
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
import java.util.Locale;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** ما تحتاجه الواجهة من الهاتف ولا توفره إضافات Capacitor الرسمية. تستدعيه public/js/native.js. */
@CapacitorPlugin(name = "Madar")
public class MadarPlugin extends Plugin {

    private Integer background;

    /** push = false إذا بُني التطبيق دون google-services.json، وعندها طلب رمز الإشعارات يوقف التطبيق. */
    /** ودجت الشاشة الرئيسية (2.6): التطبيق يكتب ما يعرضه الودجت، فيُرسم من جديد. يعيد عدد الودجت على الشاشة. */
    @PluginMethod
    public void widgetData(PluginCall call) {
        String d = call.getString("data", "");
        Context c = getContext();
        Widgets.prefs(c).edit().putString(Widgets.DATA, d == null ? "" : d).apply();
        int n = Widgets.refresh(c);
        call.resolve(new JSObject().put("count", n));
    }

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
        FocusGuard g = FocusGuard.running;
        if (g != null) {
            g.refresh();
        }
        call.resolve(new JSObject().put("enabled", guardEnabled()).put("alive", FocusGuard.running != null));
    }

    /** هل فعّل الطالب خدمة الحجب في إعدادات إمكانية الوصول؟ */
    @PluginMethod
    public void guardStatus(PluginCall call) {
        call.resolve(new JSObject().put("enabled", guardEnabled()).put("alive", FocusGuard.running != null));
    }

    // ---- تجهيز التركيز العميق: كل ما يحتاجه الحجب ليعمل، وحالته ----

    /** الشركة المصنعة إن كانت من التي توقف التطبيقات في الخلفية: xiaomi, oppo, vivo, huawei. */
    static String maker() {
        String m = (Build.MANUFACTURER + " " + Build.BRAND).toLowerCase(Locale.ROOT);
        if (m.contains("xiaomi") || m.contains("redmi") || m.contains("poco")) {
            return "xiaomi";
        }
        if (m.contains("oppo") || m.contains("realme") || m.contains("oneplus")) {
            return "oppo";
        }
        if (m.contains("vivo") || m.contains("iqoo")) {
            return "vivo";
        }
        if (m.contains("huawei") || m.contains("honor")) {
            return "huawei";
        }
        return "";
    }

    /**
     * access: خدمة الحجب مفعّلة في إمكانية الوصول. alive: تعمل الآن. battery: مدار مستثنى من تحسين البطارية.
     * notify: الإشعارات مسموحة. maker: الشركة إن احتاجت خطوات إضافية. popup: إذن النوافذ في الخلفية
     * (شاومي وحدها تتيح قراءته، وغيرها null). sideload: أندرويد 13 فما فوق والتطبيق مثبت من ملف APK،
     * فيحتاج «السماح بالإعدادات المقيّدة» قبل تفعيل إمكانية الوصول.
     */
    @PluginMethod
    public void focusCheck(PluginCall call) {
        Context c = getContext();
        PowerManager pm = (PowerManager) c.getSystemService(Context.POWER_SERVICE);
        JSObject out = new JSObject()
            .put("access", guardEnabled())
            .put("alive", FocusGuard.running != null)
            .put("battery", pm != null && pm.isIgnoringBatteryOptimizations(c.getPackageName()))
            .put("notify", NotificationManagerCompat.from(c).areNotificationsEnabled())
            .put("maker", maker())
            .put("sdk", Build.VERSION.SDK_INT)
            .put("sideload", Build.VERSION.SDK_INT >= 33 && !"com.android.vending".equals(installer()));
        Boolean popup = miuiPopup();
        if (popup != null) {
            out.put("popup", popup.booleanValue());
        }
        call.resolve(out);
    }

    private String installer() {
        try {
            PackageManager pm = getContext().getPackageManager();
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                return pm.getInstallSourceInfo(getContext().getPackageName()).getInstallingPackageName();
            }
            return pm.getInstallerPackageName(getContext().getPackageName());
        } catch (Exception e) {
            return null;
        }
    }

    /** شاومي: إذن «عرض النوافذ المنبثقة أثناء التشغيل في الخلفية» (العملية 10021). null في غيرها. */
    private Boolean miuiPopup() {
        if (!"xiaomi".equals(maker())) {
            return null;
        }
        try {
            AppOpsManager ops = (AppOpsManager) getContext().getSystemService(Context.APP_OPS_SERVICE);
            java.lang.reflect.Method m = AppOpsManager.class.getMethod("checkOpNoThrow", int.class, int.class, String.class);
            int mode = (Integer) m.invoke(ops, 10021, android.os.Process.myUid(), getContext().getPackageName());
            return mode == AppOpsManager.MODE_ALLOWED;
        } catch (Exception e) {
            return null;
        }
    }

    /** يفتح مكان الإعداد مباشرة: access, battery, notify, autostart, popup, details. */
    @PluginMethod
    public void focusOpen(PluginCall call) {
        String what = call.getString("what", "");
        String pkg = getContext().getPackageName();
        Uri me = Uri.parse("package:" + pkg);
        List<Intent> tries = new ArrayList<>();
        switch (what) {
            case "access": {
                ComponentName svc = new ComponentName(getContext(), FocusGuard.class);
                Bundle args = new Bundle();
                args.putString(":settings:fragment_args_key", svc.flattenToString());
                if (Build.VERSION.SDK_INT >= 33) {
                    tries.add(new Intent("android.settings.ACCESSIBILITY_DETAILS_SETTINGS")
                        .putExtra(Intent.EXTRA_COMPONENT_NAME, svc.flattenToString()));
                }
                tries.add(new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)
                    .putExtra(":settings:fragment_args_key", svc.flattenToString())
                    .putExtra(":settings:show_fragment_args", args));
                break;
            }
            case "battery":
                tries.add(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, me));
                tries.add(new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS));
                break;
            case "notify":
                tries.add(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, pkg));
                break;
            case "autostart":
                for (String[] c : AUTOSTART) {
                    tries.add(new Intent().setComponent(new ComponentName(c[0], c[1])).putExtra("package_name", pkg).putExtra("packageName", pkg));
                }
                break;
            case "popup":
                tries.add(new Intent("miui.intent.action.APP_PERM_EDITOR")
                    .setClassName("com.miui.securitycenter", "com.miui.permcenter.permissions.PermissionsEditorActivity")
                    .putExtra("extra_pkgname", pkg));
                tries.add(new Intent("miui.intent.action.APP_PERM_EDITOR").putExtra("extra_pkgname", pkg));
                for (String[] c : POPUP) {
                    tries.add(new Intent().setComponent(new ComponentName(c[0], c[1])).putExtra("packageName", pkg));
                }
                break;
            default:
                break;
        }
        // آخر محاولة دائماً: صفحة معلومات التطبيق، ومنها كل أذوناته وقائمة «⋮»
        tries.add(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, me));
        for (Intent i : tries) {
            try {
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getActivity().startActivity(i);
                call.resolve(new JSObject().put("opened", i.getComponent() != null ? i.getComponent().getClassName() : i.getAction()));
                return;
            } catch (ActivityNotFoundException | SecurityException e) {
                // التالي
            }
        }
        call.reject("لم نجد هذا الإعداد في هاتفك. افتحه من إعدادات الهاتف.", "NO_APP");
    }

    /** صفحات «التشغيل التلقائي» في هواتف الشركات التي توقف التطبيقات في الخلفية. */
    private static final String[][] AUTOSTART = {
        { "com.miui.securitycenter", "com.miui.permcenter.autostart.AutoStartManagementActivity" },
        { "com.coloros.safecenter", "com.coloros.safecenter.permission.startup.StartupAppListActivity" },
        { "com.coloros.safecenter", "com.coloros.safecenter.startupapp.StartupAppListActivity" },
        { "com.oplus.safecenter", "com.oplus.safecenter.permission.startup.StartupAppListActivity" },
        { "com.oppo.safe", "com.oppo.safe.permission.startup.StartupAppListActivity" },
        { "com.vivo.permissionmanager", "com.vivo.permissionmanager.activity.BgStartUpManagerActivity" },
        { "com.iqoo.secure", "com.iqoo.secure.ui.phoneoptimize.AddWhiteListActivity" },
        { "com.iqoo.secure", "com.iqoo.secure.ui.phoneoptimize.BgStartUpManager" },
        { "com.huawei.systemmanager", "com.huawei.systemmanager.startupmgr.ui.StartupNormalAppListActivity" },
        { "com.huawei.systemmanager", "com.huawei.systemmanager.appcontrol.activity.StartupAppControlActivity" },
        { "com.huawei.systemmanager", "com.huawei.systemmanager.optimize.process.ProtectActivity" },
        { "com.hihonor.systemmanager", "com.hihonor.systemmanager.startupmgr.ui.StartupNormalAppListActivity" },
    };

    /** صفحات «النوافذ المنبثقة في الخلفية» أو «الظهور فوق التطبيقات» في غير شاومي. */
    private static final String[][] POPUP = {
        { "com.coloros.safecenter", "com.coloros.safecenter.permission.floatwindow.FloatWindowListActivity" },
        { "com.oppo.safe", "com.oppo.safe.permission.floatwindow.FloatWindowListActivity" },
        { "com.vivo.permissionmanager", "com.vivo.permissionmanager.activity.SoftPermissionDetailActivity" },
        { "com.iqoo.secure", "com.iqoo.secure.ui.phoneoptimize.SoftwareManagerActivity" },
        { "com.huawei.systemmanager", "com.huawei.systemmanager.addviewmonitor.AddViewMonitorActivity" },
    };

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

    // ---- قناة تيليغرام (2.6) ----

    /** صفحة المعاينة العامة للقناة داخل مدار. colors: bg,card,ink,mut,acc,line */
    @PluginMethod
    public void channelOpen(PluginCall call) {
        String name = call.getString("name", "");
        if (!name.matches("[A-Za-z0-9_]{4,64}")) {
            call.reject("اسم القناة غير صحيح.");
            return;
        }
        Intent i = new Intent(getContext(), ChannelActivity.class)
            .putExtra(ChannelActivity.EXTRA_NAME, name)
            .putExtra(ChannelActivity.EXTRA_TITLE, call.getString("title", ""))
            .putExtra(ChannelActivity.EXTRA_COLORS, call.getString("colors", ""));
        getActivity().startActivity(i);
        call.resolve();
    }

    /** يفتح تطبيق تيليغرام على المنشور نفسه، أو يطلب تثبيته. */
    @PluginMethod
    public void tgOpen(PluginCall call) {
        String domain = call.getString("domain", "");
        if (!domain.matches("[A-Za-z0-9_]{4,64}")) {
            call.reject("اسم القناة غير صحيح.");
            return;
        }
        ChannelActivity.openTelegram(getActivity(), domain, call.getDouble("post", 0.0).longValue());
        call.resolve(new JSObject().put("app", ChannelActivity.hasTelegram(getContext())));
    }

    /** نص صفحة المعاينة t.me/s/القناة (للقائمة المختصرة). before: رقم أقدم منشور معروض. */
    @PluginMethod
    public void tgPage(PluginCall call) {
        String name = call.getString("name", "");
        long before = call.getDouble("before", 0.0).longValue();
        if (!name.matches("[A-Za-z0-9_]{4,64}")) {
            call.reject("اسم القناة غير صحيح.");
            return;
        }
        execute(() -> {
            java.net.HttpURLConnection con = null;
            try {
                java.net.URL u = new java.net.URL("https://t.me/s/" + name + (before > 0 ? "?before=" + before : ""));
                con = (java.net.HttpURLConnection) u.openConnection();
                con.setConnectTimeout(15000);
                con.setReadTimeout(20000);
                con.setRequestProperty("Accept-Language", "ar");
                try (InputStream in = con.getInputStream()) {
                    java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
                    byte[] part = new byte[16384];
                    for (int n = in.read(part); n > 0 && out.size() < 3_000_000; n = in.read(part)) {
                        out.write(part, 0, n);
                    }
                    call.resolve(new JSObject().put("html", out.toString("UTF-8")));
                }
            } catch (IOException | RuntimeException e) {
                call.reject("تعذر الوصول إلى تيليغرام. تحقق من الاتصال.", "NET", e);
            } finally {
                if (con != null) {
                    con.disconnect();
                }
            }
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

    /**
     * يحفظ الملف في «التنزيلات/مدار» مباشرة (أندرويد 10 فما فوق، دون إذن تخزين).
     * في الأقدم تظهر نافذة «حفظ باسم» كما في save.
     */
    @PluginMethod
    public void download(PluginCall call) {
        File file = cached(call);
        if (file == null) {
            return;
        }
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            save(call);
            return;
        }
        String name = call.getString("name", "madar"), type = call.getString("type", "application/octet-stream");
        execute(() -> {
            ContentResolver cr = getContext().getContentResolver();
            ContentValues v = new ContentValues();
            v.put(MediaStore.Downloads.DISPLAY_NAME, name);
            v.put(MediaStore.Downloads.MIME_TYPE, type);
            v.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/مدار");
            v.put(MediaStore.Downloads.IS_PENDING, 1);
            Uri to = cr.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
            if (to == null) {
                call.reject("تعذر الحفظ في التنزيلات.", "WRITE");
                return;
            }
            try (InputStream in = new FileInputStream(file); OutputStream out = cr.openOutputStream(to)) {
                byte[] part = new byte[65536];
                for (int n = in.read(part); n > 0; n = in.read(part)) {
                    out.write(part, 0, n);
                }
            } catch (IOException | RuntimeException e) {
                cr.delete(to, null, null);
                call.reject("تعذر الحفظ في التنزيلات.", "WRITE", e);
                return;
            }
            v.clear();
            v.put(MediaStore.Downloads.IS_PENDING, 0);
            cr.update(to, v, null, null);
            call.resolve(new JSObject().put("saved", true).put("where", "التنزيلات/مدار"));
        });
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
