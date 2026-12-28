# Future Owner Console — لوحة المالك المركزي

بوابة القيادة والتحكم المركزية لمنظومة المستقبل (متوافقة مع الهواتف والأندرويد وPWA).

## خطوات النشر على GitHub Pages (في دقيقتين)

1. أنشئ مستودعاً (Repository) جديداً على GitHub (مثلاً: `future-owner-console`).
2. ارفع الملفات الموجودة في هذا المجلد إلى جذر المستودع:
   - `index.html`
   - `manifest.json`
   - `sw.js`
   - `README.md`
3. ادخل إلى **Settings** ← **Pages**.
4. من تحت **Build and deployment** اختر:
   - Source: `Deploy from a branch`
   - Branch: `main` والمجلد `/ (root)`
5. اضغط **Save**، وخلال دقيقة سيكون تطبيقك شغالاً على رابط `https://<username>.github.io/future-owner-console/`.

## الربط المباشر بقاعدة بيانات المستقبل (Cloudflare D1)

- الرابط الافتراضي مضبوط على: `https://idara-owner-console.mohmedballa777.workers.dev`
- من داخل التطبيق افتح **الإعدادات ← إعدادات قاعدة البيانات (Cloudflare D1)** وأضف مفتاح الوصول (API Token) إذا فعّلت الحماية على الـ Worker.
- **مهم أمنياً:** لا تضع أبداً مفاتيح سرية أو كلمات مرور داخل الكود المرفوع على GitHub.
