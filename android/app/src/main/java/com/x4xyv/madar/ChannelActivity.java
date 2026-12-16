package com.x4xyv.madar;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Typeface;
import android.net.Uri;
import android.os.Bundle;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * قناة تيليغرام داخل مدار (2.6): صفحة المعاينة العامة https://t.me/s/القناة في WebView،
 * بكل منشوراتها كما في تيليغرام، والتمرير إلى الأعلى يحمّل الأقدم. ألوانها من ثيم التطبيق.
 * الروابط الخارجية تفتح خارج التطبيق، ورابط أي منشور (ومنه ما لا تعرضه المعاينة، كالفيديو الكبير)
 * يفتح تطبيق تيليغرام على المنشور نفسه، فتُحسب المشاهدة رسمياً.
 */
public class ChannelActivity extends Activity {

    static final String EXTRA_NAME = "name", EXTRA_TITLE = "title", EXTRA_COLORS = "colors";
    private static final Pattern POST = Pattern.compile("^/(?:s/)?([A-Za-z0-9_]{4,64})/(\\d+)");
    private WebView web;
    private String name;
    private int[] col; // bg, card, ink, mut, acc, line

    private int dp(float v) {
        return Math.round(TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics()));
    }

    private static int parse(String s, int def) {
        try {
            return Color.parseColor(s);
        } catch (Exception e) {
            return def;
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        name = getIntent().getStringExtra(EXTRA_NAME);
        if (name == null || !name.matches("[A-Za-z0-9_]{4,64}")) {
            finish();
            return;
        }
        String[] c = String.valueOf(getIntent().getStringExtra(EXTRA_COLORS)).split(",");
        col = new int[] {
            parse(c.length > 0 ? c[0] : "", 0xFF172029), parse(c.length > 1 ? c[1] : "", 0xFF1F2B36),
            parse(c.length > 2 ? c[2] : "", 0xFFF4EFE6), parse(c.length > 3 ? c[3] : "", 0xFFA9B4BE),
            parse(c.length > 4 ? c[4] : "", 0xFF3DFF8B), parse(c.length > 5 ? c[5] : "", 0x22FFFFFF),
        };
        getWindow().setStatusBarColor(col[0]);
        getWindow().setNavigationBarColor(col[0]);

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(col[0]);
        root.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
        root.setFitsSystemWindows(true);

        // الشريط العلوي: رجوع، واسم القناة، و«فتح في تيليغرام»
        LinearLayout bar = new LinearLayout(this);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setPadding(dp(6), dp(6), dp(12), dp(6));
        TextView back = new TextView(this);
        back.setText("→");
        back.setTextSize(TypedValue.COMPLEX_UNIT_SP, 22);
        back.setTextColor(col[2]);
        back.setGravity(Gravity.CENTER);
        back.setContentDescription("رجوع");
        back.setOnClickListener(v -> finish());
        bar.addView(back, new LinearLayout.LayoutParams(dp(44), dp(44)));
        TextView title = new TextView(this);
        String t = getIntent().getStringExtra(EXTRA_TITLE);
        title.setText(t == null || t.isEmpty() ? "@" + name : t);
        title.setTextColor(col[2]);
        title.setTextSize(TypedValue.COMPLEX_UNIT_SP, 17);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        title.setSingleLine(true);
        bar.addView(title, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        TextView open = new TextView(this);
        open.setText("فتح في تيليغرام");
        open.setTextColor(col[4]);
        open.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
        open.setTypeface(Typeface.DEFAULT_BOLD);
        open.setPadding(dp(10), dp(8), dp(10), dp(8));
        open.setOnClickListener(v -> openTelegram(this, name, 0));
        bar.addView(open);
        root.addView(bar);

        FrameLayout box = new FrameLayout(this);
        web = new WebView(this);
        web.setBackgroundColor(col[0]);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(true);
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, true);
        ProgressBar spin = new ProgressBar(this);
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                return route(req.getUrl());
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                spin.setVisibility(View.GONE);
                view.evaluateJavascript(theme(), null);
            }
        });
        box.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        box.addView(spin, new FrameLayout.LayoutParams(dp(40), dp(40), Gravity.CENTER));
        root.addView(box, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
        setContentView(root);
        // أندرويد 13 فما فوق: الرجوع بالإيماءة يمر من هنا (onBackPressed لا يُستدعى مع الرجوع التنبؤي)
        if (android.os.Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::goBack);
        }
        web.loadUrl("https://t.me/s/" + name);
    }

    private static String hex(int c) {
        return String.format(Locale.ROOT, "#%06X", c & 0xFFFFFF);
    }

    /** ألوان ثيم مدار على صفحة المعاينة. تُضاف بعد كل تحميل، وتبقى للمنشورات التي تُحمَّل بالتمرير. */
    private String theme() {
        String bg = hex(col[0]), card = hex(col[1]), ink = hex(col[2]), mut = hex(col[3]), acc = hex(col[4]);
        String css = "html,body,.tgme_page_wrap,.tgme_channel_history,.tgme_widget_message_wrap{background:" + bg + "!important}"
            + ".tgme_background_wrap,.tgme_background,.tgme_header_search,.tgme_footer{display:none!important}"
            + ".tgme_header{background:" + bg + "!important;box-shadow:none!important}"
            + ".tgme_header_title,.tgme_channel_info_header_title{color:" + ink + "!important}"
            + ".tgme_widget_message_bubble{background:" + card + "!important;color:" + ink + "!important;box-shadow:none!important;border-radius:16px!important}"
            + ".tgme_widget_message_bubble_tail{display:none!important}"
            + ".tgme_widget_message_text,.tgme_widget_message_author,.tgme_widget_message_author_name,.tgme_widget_message_poll_question,.tgme_widget_message_document_title{color:" + ink + "!important}"
            + ".tgme_widget_message_meta,.tgme_widget_message_views,.tgme_widget_message_date,.tgme_widget_message_document_extra,.tgme_header_counter{color:" + mut + "!important}"
            + ".tgme_widget_message_service_date,.tme_messages_more{background:" + card + "!important;color:" + mut + "!important}"
            + ".tgme_widget_message_text a,.tgme_widget_message_link a,.tgme_widget_message_inline_button,.tgme_action_button_new{color:" + acc + "!important}"
            + ".tgme_widget_message_reactions .tgme_reaction{background:" + bg + "!important;color:" + ink + "!important}";
        return "(function(){var s=document.getElementById('madar-theme');if(!s){s=document.createElement('style');s.id='madar-theme';document.head.appendChild(s);}s.textContent="
            + org.json.JSONObject.quote(css) + ";document.documentElement.style.colorScheme='" + (Color.luminance(col[0]) < .4 ? "dark" : "light") + "';})()";
    }

    /** يقرر أين يُفتح الرابط: صفحة المعاينة هنا، والمنشور في تيليغرام، والبقية في المتصفح. */
    private boolean route(Uri u) {
        String scheme = String.valueOf(u.getScheme()), host = String.valueOf(u.getHost()).toLowerCase(Locale.ROOT), path = String.valueOf(u.getPath());
        if ("tg".equals(scheme)) {
            external(this, u);
            return true;
        }
        if (host.equals("t.me") || host.equals("telegram.me") || host.endsWith(".t.me")) {
            if (path.startsWith("/s/" + name) || path.equals("/s/" + name + "/")) {
                return false; // المعاينة نفسها والتمرير إلى الأقدم
            }
            Matcher m = POST.matcher(path);
            if (m.find()) {
                openTelegram(this, m.group(1), Long.parseLong(m.group(2)));
            } else if (path.startsWith("/v/") || path.startsWith("/js/") || path.startsWith("/css/")) {
                return false;
            } else {
                String domain = path.replaceAll("^/(s/)?", "").split("/")[0];
                if (domain.matches("[A-Za-z0-9_]{4,64}")) {
                    openTelegram(this, domain, 0);
                } else {
                    external(this, u);
                }
            }
            return true;
        }
        if (host.endsWith("telegram.org") || host.endsWith("telesco.pe") || host.endsWith("cdn-telegram.org")) {
            return false;
        }
        external(this, u);
        return true;
    }

    private static void external(Context c, Uri u) {
        try {
            c.startActivity(new Intent(Intent.ACTION_VIEW, u).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        } catch (ActivityNotFoundException e) {
            // لا متصفح
        }
    }

    /** هل في الهاتف تطبيق يفتح روابط tg (تيليغرام أو نسخة منه)؟ */
    static boolean hasTelegram(Context c) {
        Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse("tg://resolve?domain=telegram"));
        return !c.getPackageManager().queryIntentActivities(i, PackageManager.MATCH_DEFAULT_ONLY).isEmpty();
    }

    /**
     * يفتح تطبيق تيليغرام على المنشور نفسه (post = 0 للقناة). إن لم يكن مثبتاً يطلب تثبيته،
     * مع خيار فتح المنشور في المتصفح.
     */
    static void openTelegram(Activity a, String domain, long post) {
        Uri tg = Uri.parse("tg://resolve?domain=" + domain + (post > 0 ? "&post=" + post : ""));
        Uri web = Uri.parse("https://t.me/" + domain + (post > 0 ? "/" + post : ""));
        if (hasTelegram(a)) {
            try {
                a.startActivity(new Intent(Intent.ACTION_VIEW, tg).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
                return;
            } catch (ActivityNotFoundException e) {
                // يُعرض الخيار أدناه
            }
        }
        a.runOnUiThread(() -> new AlertDialog.Builder(a)
            .setTitle("تيليغرام غير مثبت")
            .setMessage("ثبّت تطبيق تيليغرام لتفتح المنشور فيه، فتُحسب مشاهدتك. أو افتحه الآن في المتصفح.")
            .setPositiveButton("تثبيت تيليغرام", (d, w) -> {
                try {
                    a.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=org.telegram.messenger")));
                } catch (ActivityNotFoundException e) {
                    external(a, Uri.parse("https://telegram.org/android"));
                }
            })
            .setNeutralButton("فتح في المتصفح", (d, w) -> external(a, web))
            .setNegativeButton("إلغاء", null)
            .show());
    }

    private void goBack() {
        if (web != null && web.canGoBack()) {
            web.goBack();
        } else {
            finish();
        }
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        goBack();
    }

    @Override
    protected void onDestroy() {
        if (web != null) {
            web.destroy();
        }
        super.onDestroy();
    }
}
