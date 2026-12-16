package com.x4xyv.madar;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import androidx.core.app.ActivityCompat;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import java.util.Arrays;
import java.util.Map;

/** قنوات الإشعارات، وعرض رسائل البوت. الأسماء نفسها مستعملة في public/js/notify.js. */
final class Notices {

    static final String ALARM = "alarm";
    static final String PHASE = "phase";
    static final String QUIET = "quiet";
    static final String NEWS = "news";
    static final String HABIT = "habit";
    /** رقم إشعار نهاية التحدي في الهاتف وفي رسالة البوت، فيحل أحدهما محل الآخر. */
    private static final int CHALLENGE = 2;
    private static final String HOME = "https://x4xyv-b2abb.web.app";

    private Notices() {}

    static void channels(Context c) {
        NotificationChannel alarm = new NotificationChannel(ALARM, "منبّه نهاية الجلسة والتحدي", NotificationManager.IMPORTANCE_HIGH);
        alarm.setSound(
            RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM),
            new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ALARM)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build()
        );
        alarm.enableVibration(true);
        alarm.setVibrationPattern(new long[] { 0, 500, 150, 500, 150, 800 });
        NotificationChannel phase = new NotificationChannel(PHASE, "الاستراحة والعودة إلى التركيز", NotificationManager.IMPORTANCE_HIGH);
        phase.enableVibration(true);
        NotificationChannel quiet = new NotificationChannel(QUIET, "تنبيهات الجلسة دون صوت", NotificationManager.IMPORTANCE_HIGH);
        quiet.setSound(null, null);
        NotificationChannel news = new NotificationChannel(NEWS, "رسائل البوت والتبليغات", NotificationManager.IMPORTANCE_HIGH);
        // إضافة الإشعارات المحلية تنشئ قناة اسمها Default ولا نستعملها. نعرّب اسمها فقط
        NotificationChannel other = new NotificationChannel("default", "أخرى", NotificationManager.IMPORTANCE_DEFAULT);
        // تذكير الدراسة (2.6): بعد الاستراحة، وقبل الوقت المعتاد، والعودة بعد انقطاع
        NotificationChannel habit = new NotificationChannel(HABIT, "تذكير الدراسة", NotificationManager.IMPORTANCE_HIGH);
        c.getSystemService(NotificationManager.class).createNotificationChannels(Arrays.asList(alarm, phase, quiet, news, habit, other));
    }

    /** أوقف النظام خدمة الحجب أثناء جلسة تركيز عميق: تنبيه فوري يفتح صفحة الجلسة. */
    static void guardLost(Context c) {
        if (
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ActivityCompat.checkSelfPermission(c, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) {
            return;
        }
        channels(c);
        Intent open = new Intent(Intent.ACTION_VIEW, Uri.parse(HOME + "/#/timer"), c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        PendingIntent tap = PendingIntent.getActivity(c, 7402, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        String body = "أوقف الهاتف خدمة حجب التطبيقات في مدار، فلم تعد التطبيقات محجوبة. افتح مدار لإعادة تفعيلها.";
        NotificationCompat.Builder n = new NotificationCompat.Builder(c, PHASE)
            .setSmallIcon(R.drawable.ic_stat_madar)
            .setColor(c.getColor(R.color.accent))
            .setContentTitle("توقف حجب التطبيقات")
            .setContentText(body)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
            .setCategory(NotificationCompat.CATEGORY_ERROR)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .setContentIntent(tap);
        NotificationManagerCompat.from(c).notify(7402, n.build());
    }

    /** البوت يرسل بيانات فقط: title, body, type, url, tag. */
    static void show(Context c, Map<String, String> d) {
        String title = d.get("title");
        if (title == null || title.isEmpty()) {
            return;
        }
        if (
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ActivityCompat.checkSelfPermission(c, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) {
            return;
        }
        String type = d.get("type"), tag = d.get("tag"), url = d.get("url"), body = d.get("body");
        boolean ring = "challenge_completed".equals(type);
        int id = ring ? CHALLENGE : String.valueOf(tag != null ? tag : type).hashCode() | 0x40000000;
        // نفتح صفحات تطبيقنا وحدها، مهما كان الرابط في الرسالة
        Uri page = Uri.parse(HOME + (url != null && url.startsWith("/#/") ? url : "/#/"));
        Intent open = new Intent(Intent.ACTION_VIEW, page, c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        PendingIntent tap = PendingIntent.getActivity(c, id, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        channels(c);
        NotificationCompat.Builder n = new NotificationCompat.Builder(c, ring && !MainActivity.visible ? ALARM : NEWS)
            .setSmallIcon(R.drawable.ic_stat_madar)
            .setColor(c.getColor(R.color.accent))
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
            .setCategory(ring ? NotificationCompat.CATEGORY_ALARM : NotificationCompat.CATEGORY_MESSAGE)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .setContentIntent(tap)
            // منبّه الهاتف سبق رسالة البوت وما زال معروضاً: نحدّث النص دون رنين ثانٍ
            .setOnlyAlertOnce(ring);
        if (ring) {
            n.addAction(0, "تأكيد الإنجاز", tap);
        }
        NotificationManagerCompat.from(c).notify(id, n.build());
    }
}
