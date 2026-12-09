# قائمة تجهيز وتشغيل النشر

- [ ] أنشئ نسخة آمنة خارج GitHub من `data/db.json` إذا احتوت بيانات لازمة.
- [ ] انسخ `.env.example` إلى `.env` وولّد `SECRET` و`ADMIN_TOKEN` جديدين.
- [ ] شغّل `npm run doctor` و`npm test` وسجل النتائج كما ظهرت.
- [ ] افحص `git status` وتأكد من عدم إضافة `.env` أو قاعدة البيانات أو Keystore.
- [ ] أنشئ مستودع GitHub خاصاً أو عاماً حسب قرارك وارفع المشروع.
- [ ] اربط Render كـWeb Service، وليس Static Site، واستخدم `npm start` و`/api/health`.
- [ ] لا تخزن حسابات حقيقية على استضافة قرصها مؤقت.
- [ ] تحقق من HTTPS ومن `/api/health` و`/api/docs` و`/api/home` بعد النشر.
- [ ] شغّل GitHub Actions لبناء Android مع رابط HTTPS المنشور.
- [ ] لا تعتبر APK جاهزاً حتى تظهر نتيجة البناء Success وتنزيل Artifact.
- [ ] اختبر PWA وAPK على جهاز Android فعلي قبل مشاركة روابطهما.
- [ ] احتفظ بنسخة احتياطية خارج الاستضافة وجرّب الاستعادة.
