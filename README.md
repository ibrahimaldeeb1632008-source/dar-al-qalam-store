# دار القلم — متجر الكتب

موقع ثابت (HTML + CSS + JS، بدون build) بيقرأ كل حاجة من `catalog.json`.

## إضافة كتاب جديد

افتح `catalog.json` وزوّد عنصر في `books`:

```json
{
  "slug": "book-slug",
  "title": "اسم الكتاب",
  "line": "سطر واحد يوصفه",
  "category": "programming",
  "pages": 120,
  "price": 100,
  "cover": "covers/cover-book-slug.jpg",
  "flags": [],
  "tags": ["كلمات", "للبحث"],
  "featured": false
}
```

- `slug` لازم يكون فريد (هو اللي بيبني رابط الصفحة `book.html?slug=...`).
- `category` لازم يكون واحد من `id` في `categories` (tafsir / languages / programming / coloring / scripts / kids).
- `price: null` بيخلي الكتاب يظهر «قريبًا» من غير سعر ومن غير زر شراء.
- الغلاف: صورة في `covers/` بنسبة 900×1287 (أو أي مقاس قريب).

مفيش حاجة تانية مطلوبة: الصفحة الرئيسية والأقسام والبحث وصفحة الكتاب كلها بتتبني أوتوماتيك من الملف.

## الأسعار

في `catalog.json` → `pricing`:

```json
"pricing": { "single": 100, "additional": 50 }
```

- `single`: سعر الكتاب الأول.
- `additional`: سعر كل كتاب إضافي في نفس الطلب.

الإجمالي في السلة = `single + additional × (عدد الكتب − 1)`.

## الدفع

- دلوقتي: فودافون كاش على `site.vodafoneCash`، والملف يتبعت على واتساب.
- بعدين: `onlinePayment.enabled = true` و`provider` = رابط بوابة الدفع (Paymob / Fawry) وبيظهر زر دفع إلكتروني في السلة.

## النشر

الموقع بيتنشر على Netlify (سحب وإفلات مجلد الموقع). أي تعديل: ارفع المجلد تاني، والنشر بيبقى فوري.

## الملفات

```
index.html      الرئيسية: هيرو + أقسام + مكتبة + بحث
book.html       صفحة كتاب (بتتبني من catalog.json حسب ?slug=)
cart.html       السلة وصفحة الطلب (رسالة واتساب جاهزة)
about.html      عن الدار
404.html        صفحة الخطأ
catalog.json    كل البيانات
assets/         ستايل + سكربت + خطوط
covers/         أغلفة الكتب
```
