'use strict'
const { allocateFefo, applyAllocations } = require('./stock')

const CATEGORIES = [
  ['مسكنات وخوافض حرارة', 'Pain & fever'],
  ['مضادات حيوية', 'Antibiotics'],
  ['الجهاز الهضمي', 'Digestive'],
  ['الحساسية والأنف', 'Allergy & sinus'],
  ['فيتامينات ومكملات', 'Vitamins'],
  ['العناية بالبشرة', 'Skin care'],
  ['مستلزمات طبية', 'Medical supplies'],
  ['الضغط والسكر', 'Chronic care'],
  ['البرد والكحة', 'Cold & cough'],
  ['العناية بالعين', 'Eye care']
]

// trade_ar, trade_en, scientific, category, unit, price, cost, reorder, barcode
const PRODUCTS = [
  ['بنادول أدفانس ٥٠٠ مجم', 'Panadol Advance 500mg', 'Paracetamol', 0, 'علبة ٢٤ قرص', 42, 31, 12, '6281001001234'],
  ['أوجمنتين ١ جم', 'Augmentin 1g', 'Amoxicillin + Clavulanic acid', 1, 'علبة ١٤ قرص', 187, 152, 8, '6281001002340'],
  ['كونجستال', 'Congestal', 'Paracetamol + Pseudoephedrine', 8, 'علبة ٢٠ قرص', 36, 26, 10, '6281001003456'],
  ['فولتارين ٥٠ مجم', 'Voltaren 50mg', 'Diclofenac sodium', 0, 'علبة ٢٠ قرص', 58, 44, 10, '6281001004562'],
  ['نيكسيوم ٤٠ مجم', 'Nexium 40mg', 'Esomeprazole', 2, 'علبة ١٤ قرص', 165, 132, 6, '6281001005678'],
  ['زيرتك ١٠ مجم', 'Zyrtec 10mg', 'Cetirizine', 3, 'علبة ١٠ أقراص', 45, 34, 10, '6281001006784'],
  ['كلاريتين ١٠ مجم', 'Claritine 10mg', 'Loratadine', 3, 'علبة ١٠ أقراص', 52, 40, 8, '6281001007890'],
  ['أوتريفين نقط أنف', 'Otrivin Nasal Spray', 'Xylometazoline', 3, 'زجاجة ١٠ مل', 63, 48, 8, '6281001008906'],
  ['بروفين شراب للأطفال', 'Brufen Syrup 100mg/5ml', 'Ibuprofen', 0, 'زجاجة ١٠٠ مل', 49, 37, 8, '6281001009012'],
  ['أموكسيل ٥٠٠ مجم', 'Amoxil 500mg', 'Amoxicillin', 1, 'كبسولة ٢١', 96, 78, 6, '6281001010128'],
  ['زيثروماكس ٢٠٠ مجم شراب', 'Zithromax 200mg/5ml', 'Azithromycin', 1, 'زجاجة ٣٠ مل', 128, 104, 5, '6281001011234'],
  ['جلوكوفاج ٥٠٠ مجم', 'Glucophage 500mg', 'Metformin', 7, 'علبة ٣٠ قرص', 54, 41, 10, '6281001012340'],
  ['كونكور ٥ مجم', 'Concor 5mg', 'Bisoprolol', 7, 'علبة ٣٠ قرص', 78, 61, 8, '6281001013456'],
  ['أملور ٥ مجم', 'Amlor 5mg', 'Amlodipine', 7, 'علبة ٣٠ قرص', 66, 51, 8, '6281001014562'],
  ['فيتامين سي ١٠٠٠ فوار', 'Vitamin C 1000 Effervescent', 'Ascorbic acid', 4, 'أنبوب ٢٠ قرص', 72, 54, 12, '6281001015678'],
  ['أوميجا ٣ بلس', 'Omega 3 Plus', 'Fish oil', 4, 'علبة ٦٠ كبسولة', 210, 168, 6, '6281001016784'],
  ['فيروجلوبين شراب', 'Feroglobin Syrup', 'Iron + Folic acid', 4, 'زجاجة ٣٠٠ مل', 118, 94, 6, '6281001017890'],
  ['فيتامين د ٥٠٠٠٠', 'Vitamin D3 50000 IU', 'Cholecalciferol', 4, 'علبة ٨ كبسولات', 88, 66, 8, '6281001018906'],
  ['فوسيدين مرهم', 'Fucidin Ointment', 'Fusidic acid', 5, 'أنبوب ١٥ جم', 74, 58, 8, '6281001019012'],
  ['بيبانثين كريم', 'Bepanthen Cream', 'Dexpanthenol', 5, 'أنبوب ٣٠ جم', 92, 73, 6, '6281001020128'],
  ['توبكس قطرة عين', 'Tobrex Eye Drops', 'Tobramycin', 9, 'زجاجة ٥ مل', 68, 53, 6, '6281001021234'],
  ['ريفرش تيرز قطرة', 'Refresh Tears', 'Carboxymethylcellulose', 9, 'زجاجة ١٥ مل', 57, 43, 6, '6281001022340'],
  ['بروكلين شراب كحة', 'Bronchicum Cough Syrup', 'Thyme extract', 8, 'زجاجة ١٠٠ مل', 84, 66, 8, '6281001023456'],
  ['شاش طبي ١٠×١٠', 'Sterile Gauze 10x10', 'Cotton gauze', 6, 'باكت ١٠ قطع', 32, 21, 20, '6281001024562'],
  ['لاصق جروح مقاوم للماء', 'Waterproof Adhesive Plaster', 'Bandage', 6, 'علبة ٢٠ لاصقة', 26, 17, 20, '6281001025678'],
  ['كمامات طبية ٥٠ قطعة', 'Medical Face Masks 50pcs', 'Surgical mask', 6, 'علبة ٥٠ كمامة', 95, 70, 10, '6281001026784'],
  ['جهاز قياس ضغط رقمي', 'Digital Blood Pressure Monitor', 'Sphygmomanometer', 6, 'جهاز', 890, 720, 2, '6281001027890'],
  ['محلول ملح ٠٫٩٪', 'Normal Saline 0.9%', 'Sodium chloride', 6, 'زجاجة ٥٠٠ مل', 22, 14, 15, '6281001028906']
]

const SUPPLIERS = [
  ['شركة النيل للأدوية', '01001234567', 'القاهرة — مدينة نصر', 0],
  ['ابن سينا فارما', '01112345678', 'الجيزة — الدقي', 0],
  ['المصرية للمستلزمات الطبية', '01223456789', 'الإسكندرية — سموحة', 0]
]

function mulberry32 (a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const pad = (n, w = 2) => String(n).padStart(w, '0')
function isoLocal (d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}
function dayOffset (days) {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return d
}



function seedDemoData (db, { days = 24, reset = true } = {}) {
  const rnd = mulberry32(20261212)
  const now = isoLocal(new Date())

  const run = db.transaction(() => {
    if (reset) {
      db.exec(`DELETE FROM return_items; DELETE FROM returns; DELETE FROM sale_batch_alloc;
        DELETE FROM sale_items; DELETE FROM sales; DELETE FROM purchase_items; DELETE FROM purchases;
        DELETE FROM stock_movements; DELETE FROM supplier_payments; DELETE FROM batches;
        DELETE FROM products; DELETE FROM suppliers; DELETE FROM categories;`)
    }

    const defaults = {
      pharmacy_name: 'صيدلية النخيل',
      pharmacy_name_en: 'Al Nakheel Pharmacy',
      pharmacy_phone: '0100 555 7788',
      pharmacy_address: 'شارع الجمهورية، المنصورة',
      currency: 'ج.م',
      tax_rate: '0',
      receipt_footer: 'شكرًا لثقتكم — الدواء سلعة لا تُرد بعد فتحها إلا بعيب صناعي',
      language: 'ar',
      low_stock_alert: '10'
    }
    const insSetting = db.prepare('INSERT INTO settings(key, value) VALUES (?, ?) ON CONFLICT(key) DO NOTHING')
    for (const [k, v] of Object.entries(defaults)) insSetting.run(k, v)

    const insCat = db.prepare('INSERT INTO categories(name_ar, name_en, created_at) VALUES (?, ?, ?)')
    const catIds = CATEGORIES.map(c => insCat.run(c[0], c[1], now).lastInsertRowid)

    const insSup = db.prepare('INSERT INTO suppliers(name, phone, address, opening_balance, created_at) VALUES (?, ?, ?, ?, ?)')
    const supIds = SUPPLIERS.map(s => insSup.run(s[0], s[1], s[2], s[3], now).lastInsertRowid)

    const insProd = db.prepare(`INSERT INTO products
      (barcode, trade_name_ar, trade_name_en, scientific_name, category_id, unit, price, cost_price, reorder_level, is_active, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`)
    const insBatch = db.prepare(`INSERT INTO batches
      (product_id, batch_no, expiry_date, qty, cost_price, supplier_id, received_at, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)

    const products = []
    PRODUCTS.forEach((p, i) => {
      const id = insProd.run(p[8], p[0], p[1], p[2], catIds[p[3]], p[4], p[5], p[6], p[7], now, now).lastInsertRowid
      products.push({ id, price: p[5], cost: p[6], name: p[0], barcode: p[8], unit: p[4], cat: p[3] })

      const nBatches = 1 + Math.floor(rnd() * 3)
      for (let b = 0; b < nBatches; b++) {
        let off
        if (i % 9 === 0 && b === 0) off = -12 - Math.floor(rnd() * 40)
        else if (i % 3 === 0 && b === 0) off = 4 + Math.floor(rnd() * 54)
        else off = 200 + Math.floor(rnd() * 620)
        const expiry = isoLocal(dayOffset(off)).slice(0, 10)
        const qty = (i % 3 === 0 ? 70 : 30) + Math.floor(rnd() * 90)
        insBatch.run(id, `B2026${pad(i + 1)}-${b + 1}`, expiry, qty, p[6], supIds[i % supIds.length], now, now)
      }
    })

    const insPur = db.prepare(`INSERT INTO purchases(invoice_no, supplier_id, created_at, subtotal, discount, total, paid, note, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'received')`)
    const insPurItem = db.prepare(`INSERT INTO purchase_items(purchase_id, product_id, batch_id, qty, unit_cost, line_total, expiry_date)
      VALUES (?, ?, ?, ?, ?, ?, ?)`)
    const purPlan = [
      { sup: 0, daysAgo: 18, items: [0, 1, 4, 12, 20], paidRatio: 0.6 },
      { sup: 1, daysAgo: 9, items: [2, 5, 6, 14, 15, 23], paidRatio: 1 },
      { sup: 2, daysAgo: 3, items: [24, 25, 26, 27], paidRatio: 0.35 }
    ]
    let purNo = 1
    for (const plan of purPlan) {
      const created = isoLocal(dayOffset(-plan.daysAgo))
      let subtotal = 0
      const rows = plan.items.map(idx => {
        const p = products[idx]
        const qty = 20 + Math.floor(rnd() * 40)
        const line = qty * p.cost
        subtotal += line
        return { p, qty, line, expiry: isoLocal(dayOffset(300 + Math.floor(rnd() * 400))).slice(0, 10) }
      })
      const discount = Math.round(subtotal * 0.02)
      const total = subtotal - discount
      const paid = Math.round(total * plan.paidRatio)
      const pid = insPur.run(`PUR-${pad(purNo++, 5)}`, supIds[plan.sup], created, subtotal, discount, total, paid, null).lastInsertRowid
      for (const r of rows) {
        const bid = insBatch.run(r.p.id, `PUR${pid}-${r.p.id}`, r.expiry, r.qty, r.p.cost, supIds[plan.sup], created, created).lastInsertRowid
        insPurItem.run(pid, r.p.id, bid, r.qty, r.p.cost, r.line, r.expiry)
        db.prepare(`INSERT INTO stock_movements(product_id, batch_id, qty_change, reason, ref_type, ref_id, note, created_at)
          VALUES (?, ?, ?, 'purchase', 'purchase', ?, NULL, ?)`).run(r.p.id, bid, r.qty, pid, created)
      }
    }

    const insSale = db.prepare(`INSERT INTO sales(invoice_no, created_at, subtotal, discount, tax_rate, tax_amount, total, paid, change_amount, payment_method, customer_name, note, status)
      VALUES (?, ?, ?, ?, 0, 0, ?, ?, ?, ?, NULL, NULL, 'completed')`)
    const insItem = db.prepare(`INSERT INTO sale_items(sale_id, product_id, product_name, barcode, unit, qty, unit_price, unit_cost, discount, line_total, returned_qty)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`)
    const insAlloc = db.prepare('INSERT INTO sale_batch_alloc(sale_item_id, batch_id, qty, unit_cost) VALUES (?, ?, ?, ?)')

    let saleNo = 1
    for (let d = days - 1; d >= 0; d--) {
      const day = dayOffset(-d)
      const weekday = day.getDay()
      const base = weekday === 5 || weekday === 6 ? 11 : 7
      const count = base + Math.floor(rnd() * 4)
      for (let s = 0; s < count; s++) {
        const at = new Date(day)
        at.setHours(9 + Math.floor(rnd() * 12), Math.floor(rnd() * 60), Math.floor(rnd() * 60), 0)
        const createdAt = isoLocal(at)

        const lines = 1 + Math.floor(rnd() * 3)
        const picks = []
        for (let l = 0; l < lines; l++) {
          const p = products[Math.floor(rnd() * products.length)]
          if (picks.some(x => x.p.id === p.id)) continue
          picks.push({ p, qty: 1 + Math.floor(rnd() * 3) })
        }
        if (!picks.length) continue
        let subtotal = 0
        for (const pick of picks) subtotal += pick.qty * pick.p.price
        const discount = rnd() > 0.75 ? Math.round(subtotal * (0.02 + rnd() * 0.04)) : 0
        const total = subtotal - discount
        const method = rnd() > 0.28 ? 'cash' : (rnd() > 0.35 ? 'card' : 'wallet')
        const paid = method === 'cash' ? Math.ceil(total / 5) * 5 : total
        const saleId = insSale.run(`INV-${pad(saleNo++, 5)}`, createdAt, subtotal, discount, total, paid, paid - total, method).lastInsertRowid

        for (const pick of picks) {
          const { allocations } = allocateFefo(db, pick.p.id, pick.qty, createdAt.slice(0, 10))
          if (!allocations.length) continue
          const unitCost = allocations[0].unit_cost
          const lineTotal = pick.qty * pick.p.price
          const itemId = insItem.run(saleId, pick.p.id, pick.p.name, pick.p.barcode, pick.p.unit, pick.qty, pick.p.price, unitCost, 0, lineTotal).lastInsertRowid
          for (const a of allocations) insAlloc.run(itemId, a.batch_id, a.qty, a.unit_cost)
          applyAllocations(db, pick.p.id, allocations, 'sale', 'sale', saleId, createdAt)
        }
      }
    }
  })
  run()
  return { ok: true }
}

function isSeeded (db) {
  const p = db.prepare('SELECT COUNT(*) AS c FROM products').get().c
  const s = db.prepare('SELECT COUNT(*) AS c FROM sales').get().c
  return p > 0 || s > 0
}

module.exports = { seedDemoData, isSeeded, CATEGORIES, PRODUCTS, SUPPLIERS, mulberry32, isoLocal, dayOffset, pad }
