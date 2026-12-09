# دليل تشغيل ونشر Cinema Platform

هذا المشروع Node.js واحد يخدم الواجهة وواجهات API على المنفذ 8080. لا تنشر مجلد `web/` وحده، لأنه لا يشغّل الخادم أو API.

## التشغيل على Android عبر Termux

ثبّت Node.js في Termux، ثم انسخ مجلد المشروع إلى `~/Cinema_Platform`. الحد الأدنى المحدد في `package.json` هو Node.js 18.17.

```bash
cd ~/Cinema_Platform
node --version
cp .env.example .env
nano .env
node server/index.js
```

افتح `http://127.0.0.1:8080` على الهاتف نفسه. للوصول من جهاز آخر على شبكة Wi‑Fi نفسها، استخرج عنوان الهاتف المحلي باستخدام `ip addr show wlan0` أو إعدادات الشبكة، ثم افتح `http://<عنوان-الهاتف>:8080`. قد يمنع جدار الشبكة هذا الاتصال. لا تستخدم `localhost` على الجهاز الآخر.

## إعداد الأسرار والبيئة

غيّر `SECRET` و`ADMIN_TOKEN` في `.env` ولا ترفع `.env` إلى GitHub. ولتوليد قيم عشوائية في Termux أو Linux استخدم:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

شغّل الأمر مرتين، واستخدم الناتج الأول في `SECRET` والثاني في `ADMIN_TOKEN`. المتغيرات هي `PORT` لمنفذ الخادم، و`HOST` لعنوان الربط، و`SECRET` لتوقيع الجلسات، و`ADMIN_TOKEN` لحماية الإدارة، و`RATE_MAX` للحد العام للطلبات في الدقيقة لكل عنوان IP، و`LOG_LEVEL` لمستوى السجل. `TMDB_API_KEY` اختياري ويُستخدم على الخادم لبيانات وصفية فقط؛ عند تركه فارغاً يبقى الموقع قابلاً للعمل من دون TMDB.

## الاختبار المحلي

```bash
npm run doctor
npm test
```

الأول يفحص إصدار Node.js واتصال Internet Archive وTVmaze. الثاني يشغّل اختبارات API والتصفح والمصادر والحسابات والإدارة. تعتمد بعض الاختبارات على توفر المصادر الخارجية.

## إنشاء Repository في GitHub

أنشئ مستودعاً باسم `cinema-platform`، ثم من مجلد المشروع:

```bash
git init
git add .
git commit -m "Prepare Cinema Platform"
git branch -M main
git remote add origin https://github.com/<username>/cinema-platform.git
git push -u origin main
```

تحقق قبل الرفع من عدم وجود `.env` أو `data/db.json` أو ملفات مستخدمين أو Keystore. `.gitignore` يستبعد ملف قاعدة البيانات والكاش والأسرار ومخرجات بناء Android. سير العمل `Node CI` يشغّل الفحوصات عند push وطلبات الدمج. سير Android يبني Debug APK عند التعديل على Android أو يدوياً.

## النشر المجاني على Render

في تاريخ إعداد هذا الدليل، توثق Render خطة مجانية لـ Web Service، لكن الخدمة تنام بعد 15 دقيقة من انعدام الطلبات وقد يستغرق تشغيلها التالي نحو دقيقة. نظام الملفات مؤقت، لذلك تضيع تغييرات `data/db.json` بعد إعادة التشغيل أو النشر أو السكون. لا تخزن حسابات حقيقية على هذه الخطة. التزامات نسب بيانات TMDB وشروطها تنطبق عند التفعيل؛ راجع [وثائق TMDB](https://developer.themoviedb.org/docs/attribution). [Render: الخطة المجانية](https://render.com/docs/free)

من لوحة Render اختر **New → Web Service** واربط المستودع. استخدم إعدادات المستودع الجذر كما يلي:

- Root Directory: اتركه فارغاً.
- Build Command: `echo 'No build step required'`؛ المشروع لا يملك اعتماديات خارجية ولا خطوة تجميع.
- Start Command: `npm start`.
- Health Check Path: `/api/health`.
- Environment: أضف `SECRET` و`ADMIN_TOKEN` عشوائيين. أضف `TMDB_API_KEY` فقط إذا أردت تفعيله.

يقرأ الخادم `PORT` الذي تضبطه المنصة ويربط على `0.0.0.0` افتراضياً. لا تضع أسراراً في متغيرات الواجهة أو ملفات Git. تحقق بعد النشر من سجل الخدمة ومن `/api/health` و`/api/docs` و`/api/home`.

إنشاء حساب Render أو GitHub أو ربطهما إجراء خارجي لم يتم تنفيذه هنا. المجانية والتوفر وحدود الاستخدام تتغير. راجع صفحة الخطة قبل اختيارها. Render توضح أن Postgres المجاني ينتهي بعد 30 يوماً، وأن خدمة Free لا تدعم قرصاً دائماً؛ لا تعتمد أيّاً منهما كمخزن دائم للحسابات.[Render: الخطة المجانية](https://render.com/docs/free) [Render: الأقراص الدائمة](https://render.com/docs/disks)

## HTTPS وPWA

يحتاج تثبيت PWA في متصفحات Android إلى HTTPS، باستثناء عنوان loopback المحلي. Render يوفر شهادة TLS المُدارة للنطاق المنشور. افتح رابط HTTPS في Chrome، ثم اختر القائمة → **Install app** أو **Add to Home screen**. اختبر manifest وservice worker بعد النشر من أدوات المتصفح. سلوك العمل دون اتصال محدود بموارد الواجهة المخزنة مؤقتاً؛ API ومصادر الأفلام تحتاج اتصالاً.

## بناء Debug APK وتنزيله

لا يوجد Android SDK أو Gradle محلياً في بيئة الفحص، ولذلك لم يُبنَ APK محلياً. بعد رفع المشروع إلى GitHub، افتح **Actions → Build Android APK → Run workflow**. اكتب رابط HTTPS العام في `server_url`، أو أضف متغير Repository باسم `CINEMA_SERVER_URL`. ترك الرابط فارغاً يضبط التطبيق على `10.0.2.2` المناسب للمحاكي فقط.

بعد نجاح المهمة افتح نتيجة التشغيل ونزّل Artifact باسم `cinema-debug-apk`. هذا ملف تجريبي غير معد للتوزيع. لم تُشغّل GitHub Actions من هذا المشروع، لذا لا يوجد APK ناجح مؤكد حتى الآن. يعتمد سير العمل رفع الملف الناتج بوصفه Artifact؛ وتشرح وثائق GitHub تنزيل artifacts والاحتفاظ بها.[GitHub Actions artifacts](https://docs.github.com/en/actions/tutorials/store-and-share-data)

لبناء Release APK يلزم توقيع موثوق. لا تضع Keystore في المستودع. لم تتم تهيئة توقيع Release، ولم يجر رفع التطبيق إلى متجر.

## قاعدة البيانات والنسخ الاحتياطي

يحفظ التطبيق بياناته في `data/db.json` كتابة ذرية، ويحفظ نسخة سابقة باسم `data/db.json.bak` عند كل كتابة ناجحة. في الاستضافة ذات القرص المؤقت قد تضيع النسختان معاً. انسخ مجلد البيانات دورياً إلى مساحة تخزين خاصة وآمنة قبل نشر تغييرات أو إعادة تشغيل بيئة قابلة للمحو:

```bash
tar czf cinema-data-$(date +%F).tar.gz data/db.json data/db.json.bak 2>/dev/null || true
```

لا ترفع النسخة إلى Repository عام. الاستعادة من نسخة احتياطية خارجية تتم بعد إيقاف الخادم، ثم وضع `db.json` في `data/` وإعادة تشغيله. لم يُنفذ نقل PostgreSQL في هذه النسخة.

## تحديث الموقع والتطبيق

ادفع التغييرات إلى فرع `main` لمراجعة نتائج CI. إذا ربطت Render بمستودع GitHub، ينشر التحديث تلقائياً وفق إعداداته. بعد تغيير رابط السيرفر أعد بناء APK بعنوان URL الجديد ونزّل Artifact حديثاً. Debug APK يثبت كتطبيق تجريبي، وقد يتطلب إزالة النسخة السابقة عند اختلاف التوقيع.

## استكشاف الأخطاء

- تعذر فتح الموقع من جهاز آخر: تأكد من عنوان IP المحلي، ومن اتصال الجهازين بالشبكة نفسها، ومن أن `HOST=0.0.0.0`.
- `npm test` يفشل عند مصدر خارجي: أعد المحاولة وتحقق من `npm run doctor` وسجل الخطأ؛ لا تعطل الاختبار لإخفاء المشكلة.
- التطبيق يعرض صفحة فارغة أو خطأ اتصال: تحقق من رابط `SERVER_URL` ومن أن السيرفر متاح عبر HTTPS. لا تستخدم `10.0.2.2` إلا في محاكي Android.
- فقدان البيانات بعد النشر المجاني: هذا متوقع عند استخدام قرص مؤقت. استعد نسخة احتياطية خارجية؛ لا توجد استعادة تلقائية من Render لملفات التطبيق المؤقتة.
- فشل بناء Android: راجع سجل GitHub Actions أولاً، وتأكد من نجاح Gradle والـSDK وأن رابط الخادم صالح.
