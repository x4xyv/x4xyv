# تطبيق أندرويد

التطبيق يحمل كل ملفات `public` داخله مع مكتبة Firebase والخطوط، فيفتح دون إنترنت ولا يحمّل واجهته من الموقع. بياناته في Firestore نفسه، فالحسابات والتحديات ولوحة الإدارة والبوت مشتركة بينه وبين الموقع.

يعمل على أندرويد 8 فأحدث.

## من أين أنزّل APK؟

كل رفع إلى GitHub يشغّل `.github/workflows/build-apk.yml`:

- **Artifacts:** تبويب Actions، ثم آخر تشغيل، ثم `madar-apk` في أسفل الصفحة. يعمل من أول رفع دون أي إعداد، ويحتاج تسجيل الدخول إلى GitHub.
- **Releases:** من الفرع `main` بعد إضافة مفتاح التوقيع. الرابط الثابت لآخر نسخة هو `https://github.com/x4xyv/x4xyv/releases/latest/download/madar.apk`.

## مفتاح التوقيع (مرة واحدة)

دون مفتاح ثابت تُوقَّع كل نسخة بتوقيع مختلف، فلا تُثبَّت فوق السابقة ويجب حذفها أولاً.

1. شغّل `sh scripts/make-key.sh`. ينشئ المفتاح في `~/madar-key` خارج المستودع.
2. في GitHub افتح Settings، ثم Secrets and variables، ثم Actions، وأضف:
   - `MADAR_KEYSTORE_BASE64`: محتوى `madar.p12.base64.txt`
   - `MADAR_KEYSTORE_PASSWORD`: محتوى `password.txt`
3. احفظ نسخة من المجلد في مكان آمن. لا ترفعه إلى GitHub ولا ترسله لأحد.

## إشعارات البوت

منبّه نهاية الجلسة والاستراحات ونهاية التحدي يجدوله الهاتف نفسه. أما رسائل البوت فتصل عبر Firebase، والتطبيق مسجّل في مشروع `x4xyv-b2abb` باسم الحزمة `com.x4xyv.madar`. ملف التسجيل `android/app/google-services.json` ليس سراً، وهو مثل `public/js/config.js`.

إن حُذف الملف يعمل التطبيق كاملاً، وتبقى رسائل البوت في صفحة التبليغات وفي تيليغرام.

## التعديل

عدّل ملفات `public` كالمعتاد وارفعها، فيُبنى التطبيق من النسخة نفسها. رقم الإصدار من `public/js/config.js`. ما تحتاجه الواجهة من الهاتف في `public/js/native.js` و`android/app/src/main/java/com/x4xyv/madar`.

للبناء على حاسوب فيه Node 24 وJDK 21 وAndroid SDK:

```sh
npm ci
npm run sync
cd android && ./gradlew assembleRelease
```
