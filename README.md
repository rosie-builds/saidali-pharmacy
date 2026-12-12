# صيدلي — Saidali Pharmacy

**نظام إدارة صيدلية كامل يعمل دون إنترنت** — Electron + React + SQLite، عربي أولًا (RTL) مع تبديل للإنجليزية، ومصمم ليتعامل مع دفعات الأدوية وتواريخ الصلاحية كأساس لكل عملية.

*A complete offline-first pharmacy management system for Windows: point of sale, batch-aware stock, purchases and supplier ledgers, expiry control, reports and backups.*

![لوحة التحكم](docs/screenshots/01-dashboard.png)

---

## المحتويات

- [ما يفعله البرنامج](#ما-يفعله-البرنامج)
- [لقطات الشاشة](#لقطات-الشاشة)
- [التشغيل والبناء](#التشغيل-والبناء)
- [المعمارية](#المعمارية)
- [قاعدة البيانات](#قاعدة-البيانات)
- [الأداء المقاس](#الأداء-المقاس)
- [التحقق (Self-test)](#التحقق-self-test)
- [النسخ الاحتياطي والاستيراد](#النسخ-الاحتياطي-والاستيراد)
- [English summary](#english-summary)

## ما يفعله البرنامج

**الأصناف والدفعات**
- كل صنف باسمه التجاري (عربي/إنجليزي) والمادة الفعالة والباركود والتصنيف والوحدة وسعر البيع والتكلفة وحد إعادة الطلب.
- كل صنف له دفعات متعددة، ولكل دفعة رقم وتاريخ انتهاء وكمية وتكلفة ومورد.
- شاشة الصنف تعرض الدفعات وحركة المخزون الكاملة لكل دفعة.

**نقطة البيع**
- بحث فوري بالباركود أو الاسم أو المادة الفعالة، وقارئ الباركود يعمل مباشرة (Enter يضيف الصنف).
- سلة مع تعديل الكميات وخصم على الفاتورة، طرق دفع (نقدي/بطاقة/محفظة)، حساب الباقي، وطباعة إيصال ٨٠ مم.
- الخصم من المخزون يتبع **أقرب صلاحية أولًا (FEFO)** ويتجاوز الدفعات المنتهية، ويُسجّل كل صرف على مستوى الدفعة.
- منع البيع بأكثر من المتاح، ومرتجعات كاملة أو جزئية مع إعادة الكمية للمخزون.

**المشتريات والموردون**
- فاتورة شراء لكل مورد تنشئ دفعات جديدة (كمية/تكلفة/صلاحية) وترفع المخزون وتحدّث تكلفة الصنف.
- كشف حساب لكل مورد: رصيد افتتاحي + مشتريات − مدفوعات، وسداد جزئي أو كامل.

**الصلاحية والمخزون**
- قوائم: قرب الانتهاء (٣٠/٦٠/٩٠ يومًا)، منتهي الصلاحية، مخزون منخفض، كل الدفعات.
- تعديل مخزون بسبب مسجّل (جرد، تالف، إعدام صلاحية، مرتجع للمورد) وتسجيل الخسارة.
- إعدام جماعي للمنتهي مع حساب قيمة الخسارة.

**التقارير**
- مبيعات يومية، تكلفة البضاعة، الربح والهامش، المبيعات حسب طريقة الدفع، أفضل الأيام.
- الأصناف الأكثر بيعًا، خسائر الصلاحية، أرصدة الموردين.
- تصدير CSV للأصناف والمبيعات والدفعات.

**الإعدادات**
- اسم الصيدلية وعنوانها وهاتفها، العملة، نسبة الضريبة، نص أسفل الإيصال، لغة الواجهة.
- نسخة احتياطية JSON كاملة، استعادة متحقق منها، استيراد أصناف من CSV، وبيانات تجريبية للتجربة.

## لقطات الشاشة

| نقطة البيع أثناء البيع | إيصال مطبوع |
|---|---|
| ![POS](docs/screenshots/04-pos-mid-sale.png) | ![Receipt](docs/screenshots/06-receipt.png) |

| الصنف ودفعاته | الدفع |
|---|---|
| ![Product batches](docs/screenshots/03-product-batches.png) | ![Payment](docs/screenshots/05-pos-payment.png) |

| قرب الانتهاء | منتهي الصلاحية |
|---|---|
| ![Near expiry](docs/screenshots/07-near-expiry.png) | ![Expired](docs/screenshots/08-expired-stock.png) |

| تقرير اليوم | تقرير ٣٠ يومًا |
|---|---|
| ![Daily report](docs/screenshots/10-daily-report.png) | ![30 day report](docs/screenshots/11-sales-report-30d.png) |

| الموردون | المشتريات |
|---|---|
| ![Suppliers](docs/screenshots/13-suppliers.png) | ![Purchases](docs/screenshots/14-purchases.png) |

| الأصناف | الإعدادات |
|---|---|
| ![Products](docs/screenshots/02-products.png) | ![Settings](docs/screenshots/15-settings.png) |

| الواجهة الإنجليزية (LTR) | نقطة البيع بالإنجليزية |
|---|---|
| ![English dashboard](docs/screenshots/16-dashboard-en.png) | ![English POS](docs/screenshots/17-pos-en.png) |

> كل اللقطات من تشغيل حقيقي للبرنامج على قاعدة بيانات تجريبية (٢٨ صنفًا، ٢٤ يوم مبيعات)، وليست صورًا مصممة.

## التشغيل والبناء

```bash
npm install          # يبني better-sqlite3 لإصدار Electron المستخدم
npm start            # بناء الواجهة + تشغيل البرنامج
npm run dist         # مثبّت Windows (NSIS) + نسخة محمولة في مجلد release/
```

- قاعدة البيانات في مجلد بيانات التطبيق (`%APPDATA%/Saidali Pharmacy/saidali.db` على ويندوز).
- التشغيل التجريبي: `npx electron . --seed-demo` لأول تشغيل ببيانات تجريبية.
- فحص ذاتي كامل: `npx electron . --selftest` — يعمل على قاعدة مؤقتة ويطبع JSON بالنتائج.
- قياس الأداء: `npx electron . --bench` — يولّد ٢٠٠٠٠ بند بيع ويقيس العمليات الحساسة.
- لقطات الشاشة: `npx electron . --shots` (على Linux مع xvfb) لإعادة توليد مجلد `docs/screenshots`.

### بناء تلقائي على GitHub Actions

`.github/workflows/build.yml` يبني على `windows-latest` عند كل دفع أو Pull Request، ويرفع المثبّت والنسخة المحمولة كـ artifacts، وعند وسم `v*` يرفق الملفات بـ Release.

## المعمارية

```
electron/
  main.js       نافذة التطبيق، IPC، الحوارات، الطباعة، تبديل قاعدة البيانات عند الاستعادة
  preload.js    جسر آمن (contextBridge) — لا وصول لـ Node من الواجهة
  db.js         فتح SQLite + WAL + الترحيلات (PRAGMA user_version)
  api.js        كل منطق العمل: منتجات، بيع، مشتريات، موردون، تقارير، نسخ احتياطي
  stock.js      تخصيص FEFO وحركة المخزون
  seed.js       بيانات تجريبية واقعية
  shots.js / bench.js / selftest.js   أدوات التحقق
src/            React + Vite (RTL، عربي/إنجليزي)
```

- `contextIsolation: true`، `nodeIntegration: false`، `sandbox: true`، وCSP تمنع أي سكربت خارجي.
- كل استدعاء من الواجهة يمر عبر قناة IPC واحدة `api` مع اسم العملية، والأخطاء تُعاد كرسائل عربية مفهومة.
- العمليات المالية كلها داخل معاملات (transactions) — بيع أو استرجاع أو شراء إما يكتمل بالكامل أو لا شيء.
- قاعدة البيانات WAL، مع فهارس على الباركود والصلاحية والتواريخ، و`foreign_keys = ON`.

## قاعدة البيانات

| الجدول | الغرض |
|---|---|
| `products` | الأصناف والأسعار والباركود (فهرس فريد جزئي) |
| `batches` | الدفعات: الصلاحية، الكمية، التكلفة، المورد |
| `sales` / `sale_items` / `sale_batch_alloc` | الفواتير، البنود، وتخصيص كل بند على دفعاته |
| `purchases` / `purchase_items` | فواتير الشراء وبنودها |
| `suppliers` / `supplier_payments` | الموردون والمدفوعات |
| `stock_movements` | كل حركة مخزون مع السبب والمرجع |
| `returns` / `return_items` | المرتجعات |
| `settings` | بيانات الصيدلية والإعدادات |

الترحيلات مرتبة في `db.js` وتُطبّق مرة واحدة حسب `PRAGMA user_version`، فأي إصدار لاحق يضيف ترحيلًا جديدًا دون كسر بيانات قائمة.

## الأداء المقاس

على قاعدة فيها **٢٠٠٠٣ بند بيع** (٥٠٠١ فاتورة) — `npx electron . --bench`:

| العملية | الزمن |
|---|---|
| بحث بالباركود | ٠٫٧٦ مللي ثانية |
| بحث بالاسم (٢٤ نتيجة) | ٠٫٢٧ مللي ثانية |
| إتمام فاتورة ٣ بنود (تخصيص دفعات + حفظ) | ١٫٣٣ مللي ثانية |
| لوحة التحكم | ١٥ مللي ثانية |
| تقرير مبيعات ٣٠ يومًا | ١٣ مللي ثانية |
| صفحة ١٠٠ فاتورة | ٠٫٩٣ مللي ثانية |

## التحقق (Self-test)

`npx electron . --selftest` — ١١ فحصًا، كلها ناجحة:

1. تحميل البيانات التجريبية (٢٨ صنفًا).
2. البيع يخصم من الدفعة الأقرب انتهاءً.
3. منع البيع بأكثر من المخزون.
4. المرتجع يعيد الكمية للدفعة نفسها ويحدّث حالة الفاتورة.
5. البيع لا يستهلك دفعة منتهية.
6. تصدير نسخة احتياطية واستعادتها بعد حذف المبيعات.
7. ملف نسخة غير صالح أو JSON مقطوع يُرفض ولا يمسّ البيانات الحية.
8. تصدير/استيراد CSV للأصناف دون تكرار.
9. إعدام دفعة منتهية يسجل خسارة بالقيمة الصحيحة.
10. لوحة التحكم والتقارير تُرجع أرقامًا متسقة (إيراد ٤٠٥٠٣، ربح ٩٤٧٥).
11. كشف حساب المورد وأرصدته.

## النسخ الاحتياطي والاستيراد

- **تصدير**: ملف JSON واحد يحتوي ١٤ جدولًا + عدد الصفوف + إصدار المخطط.
- **استعادة**: تُبنى قاعدة جديدة في ملف مؤقت، تُدخل الصفوف، ثم `integrity_check` و`foreign_key_check` ومطابقة عدد المنتجات. لو نجح كل ذلك فقط تُستبدل القاعدة الحالية (مع الاحتفاظ بنسخة من القديمة باسم `.before-import-*`). ملف تالف لا يلمس بياناتك.
- **CSV**: تصدير الأصناف/المبيعات/الدفعات بترميز UTF-8 مع BOM (يفتح في Excel بالعربي). استيراد الأصناف يحتاج `trade_name_ar` و`price`، ويحدّث بالباركود أو يضيف صنفًا جديدًا، مع تقرير أخطاء لكل سطر.

## English summary

Saidali is a Windows desktop pharmacy system built with Electron, React and SQLite (better-sqlite3 in the main process). It is Arabic-first with an English switch, and batch-aware throughout: every sale allocates stock first-expiry-first-out, records the exact batch it consumed, and refuses to sell expired or unavailable stock. It covers POS with barcode scanning and printed 80 mm receipts, purchases that create batches and supplier ledgers, expiry and low-stock screens with audited stock adjustments and write-offs, daily/profit/top-product/expiry-loss reports, validated JSON backup and restore, CSV import/export, and a bilingual settings screen. Data lives in the OS app-data folder; the schema uses WAL, foreign keys, partial indexes and versioned migrations.

`npm run dist` builds an NSIS installer and a portable exe (GitHub Actions does the same on `windows-latest` and attaches both to a `v*` release). Measured on 20,003 sale lines: barcode lookup 0.76 ms, 3-line checkout 1.33 ms, dashboard 15 ms, 30-day report 13 ms. `--selftest` runs 11 checks on a temporary database.

---

## الترخيص

MIT — استخدمه وعدّله كما تريد.
