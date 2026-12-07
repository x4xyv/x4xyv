package com.x4xyv.madar;

import androidx.annotation.NonNull;
import com.capacitorjs.plugins.pushnotifications.MessagingService;
import com.google.firebase.messaging.RemoteMessage;

/** إضافة Capacitor لا تعرض رسائل البيانات، وهي كل ما يرسله البوت. */
public class PushService extends MessagingService {

    @Override
    public void onMessageReceived(@NonNull RemoteMessage message) {
        super.onMessageReceived(message);
        Notices.show(this, message.getData());
    }
}
