<!--
  RiyadhShop - a complete open-source e-commerce store
  Copyright (c) 2026 Riyadh Alotaibi (https://github.com/RiyadhAlotaibi)
  Licensed under the MIT License. See LICENSE in the project root.
-->

<h1 align="center">RiyadhShop</h1>

<p align="center" dir="rtl">
  متجر إلكتروني متكامل ومفتوح المصدر بتصميم فاخر ورحب، ودعم كامل للعربية والإنجليزية،<br>
  ودفع عبر Stripe في وضع الاختبار (test mode)، وتقييمات وإعجابات، ولوحة إدارة حقيقية، وطبقة أمان محصنة.
</p>

<p align="center" dir="rtl">
  <a href="https://riyadhalotaibi.github.io/RiyadhShop/"><b>تجربة مباشرة</b></a>
  &nbsp;|&nbsp;
  <a href="#البدء-السريع">البدء السريع</a>
  &nbsp;|&nbsp;
  <a href="#المزايا">المزايا</a>
  &nbsp;|&nbsp;
  <a href="SECURITY.md">الأمان</a>
</p>

<p align="center">
  <a href="https://github.com/RiyadhAlotaibi/RiyadhShop/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/RiyadhAlotaibi/RiyadhShop/actions/workflows/ci.yml/badge.svg"></a>
  <a href="https://github.com/RiyadhAlotaibi/RiyadhShop/actions/workflows/pages.yml"><img alt="Pages" src="https://github.com/RiyadhAlotaibi/RiyadhShop/actions/workflows/pages.yml/badge.svg"></a>
  <img alt="Node" src="https://img.shields.io/badge/node-%3E%3D22-3c873a">
  <img alt="License" src="https://img.shields.io/badge/license-MIT-a47e4f">
</p>

![الصفحة الرئيسية لمتجر RiyadhShop](docs/screenshots/home.png)

<div dir="rtl">

## تجربة مباشرة

يشغّل موقع **[riyadhalotaibi.github.io/RiyadhShop](https://riyadhalotaibi.github.io/RiyadhShop/)** المتجر كاملا داخل متصفحك:
تعمل واجهة API نفسها ومخطط قاعدة البيانات نفسه فوق SQLite مترجمة إلى WebAssembly (sql.js)، وتبقى بياناتك داخل
متصفحك (IndexedDB). أنشئ حسابا، واشتر، واكتب تقييما، وسجّل إعجابك، وافتح لوحة الإدارة. وللبدء من جديد استخدم
زر **إعادة ضبط التجربة** (Reset demo) في الشريط العلوي.

> **حسابات تجريبية (للنسخة التجريبية فقط، ولا تستخدمها أبدا في بيئة الإنتاج):**
> المشرف `admin@riyadhshop.test` / `admin1234`، والعميل `customer@riyadhshop.test` / `customer1234`.
> وتضم صفحة تسجيل الدخول زرا للدخول بنقرة واحدة لكل منهما.

## لقطات الشاشة

| صفحة المنتج | إتمام الطلب والدفع |
| --- | --- |
| ![صفحة المنتج](docs/screenshots/product.png) | ![إتمام الطلب](docs/screenshots/checkout.png) |

| لوحة متابعة الإدارة | إدارة المنتجات |
| --- | --- |
| ![لوحة متابعة الإدارة](docs/screenshots/admin-dashboard.png) | ![إدارة المنتجات](docs/screenshots/admin-products.png) |

| أفضل 10 تقييمات | المتجر مع عوامل التصفية |
| --- | --- |
| ![أفضل التقييمات](docs/screenshots/top-reviews.png) | ![المتجر](docs/screenshots/shop.png) |

<p align="center">
  <img src="docs/screenshots/mobile-ar-home.png" width="250" alt="الصفحة الرئيسية بالعربية على الجوال">
  &nbsp;
  <img src="docs/screenshots/mobile-ar-product.png" width="250" alt="صفحة منتج بالعربية على الجوال">
  &nbsp;
  <img src="docs/screenshots/mobile-en-home.png" width="250" alt="الصفحة الرئيسية بالإنجليزية على الجوال">
</p>

## المزايا

**واجهة المتجر**
- كتالوج من 26 منتجا في 5 فئات، بصور فوتوغرافية حقيقية
- البحث، والتصفية حسب الفئة، ونطاق السعر، والترتيب (المميزة، الأحدث، السعر، التقييم، الشعبية)
- صفحات منتجات تعرض حالة المخزون، والمنتجات ذات الصلة، والتقييمات، والتعليقات
- سلة جانبية منزلقة وصفحة سلة كاملة، وشحن مجاني للطلبات فوق SAR 300
- العربية والإنجليزية مع تخطيط كامل من اليمين إلى اليسار، والتبديل بينهما متاح في أي وقت
- تصميم متجاوب من شاشات الجوال حتى الشاشات العريضة

**الحسابات وإتمام الطلب**
- إنشاء الحساب وتسجيل الدخول، مع تخزين كلمات المرور بصيغة hash (PBKDF2-SHA256)، واستخدام ملفات cookie للجلسة بخاصية HttpOnly
- إتمام الطلب ببيانات الشحن، وينشئ ذلك طلبا حقيقيا في قاعدة البيانات
- يحسب الخادم دائما الأسعار والمخزون والإجماليات، ويحجز المخزون داخل transaction
- دفع عبر Stripe Checkout في **وضع الاختبار** عند ضبط مفتاح في <span dir="ltr">`.env`</span>، مع تأكيد الدفع عبر webhook وعبر صفحة العودة
- دفع تجريبي مدمج عند عدم ضبط مفتاح (ينجح الدفع بالبطاقة <span dir="ltr">`4242 4242 4242 4242`</span>، والبطاقة <span dir="ltr">`4000 0000 0000 0002`</span> مرفوضة)
- سجل الطلبات، وخط زمني لكل طلب، وإلغاء الطلب الذي ينتظر الدفع (مع إعادة المخزون)

**المجتمع**
- تقييم من 1 إلى 5 نجوم مع مراجعة مكتوبة، تقييم واحد لكل عميل على كل منتج، ويمكن تعديله
- شارة المشتري الموثق على التقييمات الصادرة عن طلبات حقيقية
- إعجابات على المنتجات وعلى التقييمات، وقائمة محفوظة بالمنتجات المفضلة
- تعليقات على المنتجات
- قسم **أفضل 10 تقييمات** في الصفحة الرئيسية، مرتبة حسب الإعجابات

**لوحة الإدارة** (محمية بالصلاحيات على الخادم)
- لوحة المتابعة: الإيرادات، والطلبات، ومتوسط الطلب، والعملاء، ومخطط مبيعات 14 يوما، والمنتجات الأكثر مبيعا، والمخزون المنخفض، وأحدث الطلبات
- المنتجات: إنشاء وتعديل وحذف، ورفع صورة أو وضع رابطها، وحقول بالإنجليزية والعربية، والمخزون، وتمييز المنتج، وتفعيله
- الفئات، والطلبات مع تغيير حالتها (بانتظار الدفع، مدفوع، تم الشحن، تم التوصيل، ملغي)، والعملاء وصلاحياتهم
- الإشراف على التقييمات (إخفاء، إظهار، حذف) والإشراف على التعليقات

**الأمان** (التفاصيل في [SECURITY.md](SECURITY.md))
- جدار حماية للطلبات: يحظر أدوات الفحص والهجوم بناء على user agent، ومسارات الاستكشاف (<span dir="ltr">`/.env`</span>، <span dir="ltr">`/.git`</span>، `wp-login.php`، ...)،
  وتواقيع path traversal وSQL injection وXSS، وprototype pollution، وpayloads تحوي سكربتات داخل JSON
- تحديد معدل الطلبات (rate limit) لـ API ولعمليات الكتابة ولتسجيل الدخول، وقفل الحساب بعد خمس كلمات مرور خاطئة،
  وحظر تلقائي لمن يكرر المخالفة
- استعلامات SQL ذات معاملات (parameterised) في كل مكان، وتطبيق escaping على المخرجات، وContent Security Policy صارمة، وفحوصات CSRF،
  وHSTS وترويسات أمان حديثة، والتحقق من الصور المرفوعة عبر توقيع الملف (file signature)
- ملفا `robots.txt` و<span dir="ltr">`/.well-known/security.txt`</span>، وصفحة 404 مصممة خصيصا

## البدء السريع

يتطلب Node.js 22 أو أحدث.

</div>

```bash
git clone https://github.com/RiyadhAlotaibi/RiyadhShop.git
cd RiyadhShop
npm install
npm start
```

<div dir="rtl">

افتح <http://localhost:3000>. عند التشغيل الأول تنشأ قاعدة البيانات (`data/riyadhshop.db`) وتمتلئ
بمنتجات وعملاء وطلبات وتقييمات وإعجابات تجريبية.

| الأمر | ما يفعله |
| --- | --- |
| `npm start` | تشغيل المتجر |
| `npm run dev` | التشغيل مع إعادة التحميل التلقائي |
| `npm run seed` | حذف قاعدة البيانات ثم تعبئتها بالبيانات الأولية من جديد |
| `npm test` | تشغيل مجموعة الاختبارات |
| `npm run lint` | فحص الشيفرة بـ ESLint |
| `npm run build:static` | بناء النسخة التجريبية التي تعمل في المتصفح وحده، ووضع الناتج في <span dir="ltr">`dist/`</span> |
| `npm run preview:static` | بناء النسخة التجريبية الثابتة وتشغيلها على خادم محلي |

### وضع الاختبار في Stripe

انسخ <span dir="ltr">`.env.example`</span> إلى <span dir="ltr">`.env`</span>، ثم أضف مفاتيح **الاختبار** الخاصة بك من لوحة تحكم Stripe:

</div>

```bash
STRIPE_SECRET_KEY=sk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...   # optional, from "stripe listen"
PUBLIC_URL=http://localhost:3000
```

<div dir="rtl">

عند ضبط المفتاح، تعرض صفحة الطلب زر **ادفع عبر Stripe** (Pay with Stripe) الذي ينقلك إلى Stripe Checkout. استخدم بطاقة الاختبار الخاصة بـ Stripe
<span dir="ltr">`4242 4242 4242 4242`</span>. وبدون مفتاح يعمل الدفع التجريبي المدمج. يقرأ المتجر المفاتيح من <span dir="ltr">`.env`</span> فقط،
وهو ملف يتجاهله git.

## التقنيات المستخدمة

| الطبقة | الاختيار |
| --- | --- |
| الخادم | Node.js، Express 4 |
| قاعدة البيانات | SQLite (better-sqlite3 على الخادم، وsql.js في النسخة التجريبية داخل المتصفح) |
| المدفوعات | Stripe Checkout (وضع الاختبار)، ودفع تجريبي مدمج |
| الواجهة الأمامية | وحدات Vanilla JavaScript، وhash router، دون خطوة بناء |
| التنسيق | CSS مكتوب يدويا، وInter وInstrument Serif وIBM Plex Sans Arabic |
| الاختبارات | node:test على الخادم الحقيقي وعلى backend المبني على sql.js |
| CI | GitHub Actions: فحص lint، والاختبارات، وبناء النسخة الثابتة، والنشر على Pages |

## هيكل المشروع

</div>

```
server/       Express app, SQLite adapter, Stripe, security firewall
shared/       API router, schema, seed data, password hashing (used by server and browser)
public/       Storefront, admin panel, styles, product images, 404 page, robots.txt
scripts/      Seeding, image download, static demo build
test/         Auth, orders, admin guard, reviews and likes, security, static demo
docs/         Screenshots
```

<div dir="rtl">

يحتوي `shared/api.js` على API router مكتوب مرة واحدة، ويعمل في مكانين: خلف Express على الخادم،
وداخل المتصفح في النسخة التجريبية على GitHub Pages، وفي الحالتين فوق واجهة قاعدة البيانات نفسها.

## حقوق الصور

جميع صور المنتجات من [Unsplash](https://unsplash.com)، وهي مستخدمة بموجب
[Unsplash License](https://unsplash.com/license). شكرا للمصورين.

| المنتج | الصورة |
| --- | --- |
| Aura Wireless Headphones | [C D-X](https://unsplash.com/photos/PDX_a_82obo) |
| Studio Monitor Headphones | [Kiran CK](https://unsplash.com/photos/LSNJ-pltdu8) |
| Pulse True Wireless Earbuds | [Roger Cai](https://unsplash.com/photos/HuTUDQqr88c) |
| Orb Portable Speaker | [Lynda Sanchez](https://unsplash.com/photos/-WB52caEpmI) |
| Vinyl Record Player | [Immo Wegmann](https://unsplash.com/photos/u4_qppSL2hM) |
| Meridian Minimal Watch | [François Hurtaud](https://unsplash.com/photos/qSwy78OAUgo) |
| Heritage Leather Watch | [Ricky Kharawala](https://unsplash.com/photos/Yka2yhGJwjc) |
| Pulse Smartwatch | [Auguras Pipiras](https://unsplash.com/photos/O43D6CYzxqM) |
| Solstice Round Sunglasses | [charlesdeluvio](https://unsplash.com/photos/1-nx1QR5dTE) |
| Noir Classic Sunglasses | [Lucas George Wendt](https://unsplash.com/photos/3xtCeUhqZWE) |
| Terra Clay Vase Set | [Yana Hurska](https://unsplash.com/photos/zeGT9j4ltRA) |
| Sculpted White Vase | [Jocelyn Morales](https://unsplash.com/photos/giRMqme_f-Q) |
| Eucalyptus Pillar Candles | [Claudio Schwarz](https://unsplash.com/photos/e7cDMN6f0gs) |
| Lumen Table Lamp | [Joel Henry](https://unsplash.com/photos/pdIwPL3HU2s) |
| Linen Throw Pillow | [Mediamodifier](https://unsplash.com/photos/zTY9OwAfOrg) |
| Aloe in Stone Planter | [Stephanie Harvey](https://unsplash.com/photos/T0inbt7nRME) |
| Atlas Leather Backpack | [Wiser by the Mile](https://unsplash.com/photos/3o-X8WJOP5E) |
| Market Canvas Tote | [Kelly Sikkema](https://unsplash.com/photos/1Pgq9ZpIatI) |
| Bifold Leather Wallet | [Emil Kalibradov](https://unsplash.com/photos/Zf80cYcxSFA) |
| Weekender Duffel | [Erol Ahmed](https://unsplash.com/photos/9XiN0r2NWSM) |
| Slim Card Holder | [Emil Kalibradov](https://unsplash.com/photos/wL8sz3Graj4) |
| Stoneware Mug | [Samantha Ram](https://unsplash.com/photos/Ha5_JcYArf0) |
| Pour-Over Coffee Set | [Karl Fredrickson](https://unsplash.com/photos/TYIzeCiZ_60) |
| Glass French Press | [Sorin Gheorghita](https://unsplash.com/photos/flrcFG0rvZU) |
| Porcelain Teapot | [AMAL MK](https://unsplash.com/photos/IFPMKh8C02I) |
| Home Espresso Machine | [Kevin Schmid](https://unsplash.com/photos/ftA71vetxuo) |

## الترخيص

ترخيص [MIT](LICENSE) - Copyright (c) 2026 Riyadh Alotaibi

</div>
