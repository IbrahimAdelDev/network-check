# Network Check

مراقب لجودة الإنترنت على Android و iPhone: بيقيس Ping و Jitter وفقد الحزم باستمرار، ويسجل كل انقطاع وسببه.

## تطلع APK من غير Android Studio

1. اعمل Repository جديد على GitHub.
2. من فولدر المشروع:

   ```bash
   git init -b main
   git add .
   git commit -m "Network Check"
   git remote add origin https://github.com/IbrahimAdelDev/network-check.git
   git push -u origin main
   ```

3. افتح تبويب **Actions** واستنى **Android APK** يخلص.
4. نزّل `network-check-apk` من آخر الصفحة، فك الضغط، وثبّت الملف على الموبايل.
5. على سامسونج: إعدادات التطبيق ← البطارية ← **غير مقيد**.

## التعديل ومشاهدة الشكل

```bash
npm install
npm run web        # معاينة في المتصفح بأرقام تجريبية
npm run typecheck
```

التطبيق مابيشتغلش في Expo Go لأن فيه كود Native خاص بيه.

## أماكن الملفات

| المكان | فيه إيه |
| --- | --- |
| `src/screens` | الشاشات الأربعة |
| `src/theme.ts` | ألوان الفاتح والداكن |
| `src/ui` | الزجاج والأزرار والرسوم |
| `src/core/engine.ts` | حساب Jitter والفقد واكتشاف الانقطاع |
| `src/core/checks.ts` | فحص المشكلة واختبار الضغط |
| `modules/net-check/android` | القياس وخدمة الخلفية (Kotlin) |
| `modules/net-check/ios` | القياس (Swift) |

## القياس بيتم إزاي

- **Ping**: وقت TCP handshake على بورت 443، يعني رحلة واحدة رايح جاي. أنظمة الموبايل مابتديش التطبيقات ICMP مباشر.
- **Jitter**: متوسط الفرق بين كل قياس واللي بعده.
- **انقطاع**: قياسين ورا بعض من غير رد من سيرفرين مختلفين. قياس واحد ضايع بيتحسب حزمة ضايعة.
- **السبب**: لو الراوتر بيرد والإنترنت لأ، المشكلة من الشركة.
- الوقت اللي الموبايل فيه مش على أي شبكة مابيتحسبش على ثبات الخط.

## قبل Google Play

الـ APK متوقّع بمفتاح تجريبي. للنشر لازم مفتاح خاص بيك وملف AAB، وتوضيح لجوجل إن خدمة الخلفية (`specialUse`) لمراقبة الاتصال.

## iPhone

**Actions ← iOS IPA** بيطلع ملف `network-check-ipa-unsigned`، وهو IPA من غير توقيع. عشان يتثبت على آيفون لازم يتوقّع بحساب Apple، والنشر على App Store محتاج حساب Apple Developer. نظام iOS بيوقف القياس لما التطبيق يتقفل.
