'use strict'
const os = require('node:os')
const path = require('node:path')
const fs = require('node:fs')
const { openDatabase } = require('./db')
const { createApi } = require('./api')

const pad = (n, w = 2) => String(n).padStart(w, '0')
const stamp = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`

function timeIt (label, fn) {
  const start = process.hrtime.bigint()
  const value = fn()
  const ms = Number(process.hrtime.bigint() - start) / 1e6
  return { label, ms: Math.round(ms * 100) / 100, value }
}

/**
 * Seeds a throwaway database with 20,000 sale lines and times the hot paths
 * the POS touches: barcode lookup, a full checkout, dashboard and reports.
 */
function runBench ({ lines = 20000, sales = 5000, products = 160 } = {}) {
  const file = path.join(os.tmpdir(), `saidali-bench-${Date.now()}.db`)
  const db = openDatabase(file)
  const api = createApi({ db, dbFile: file, reopen: () => db })

  const now = stamp(new Date())
  db.prepare('INSERT INTO settings(key, value) VALUES (?, ?)').run('currency', 'ج.م')
  const supplierId = db.prepare('INSERT INTO suppliers(name, created_at) VALUES (?, ?)').run('مورد تجريبي', now).lastInsertRowid
  const insProduct = db.prepare(`INSERT INTO products
    (barcode, trade_name_ar, trade_name_en, scientific_name, unit, price, cost_price, reorder_level, is_active, created_at, updated_at)
    VALUES (?, ?, ?, ?, 'علبة', ?, ?, 5, 1, ?, ?)`)
  const insBatch = db.prepare(`INSERT INTO batches (product_id, batch_no, expiry_date, qty, cost_price, supplier_id, received_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
  const productIds = []
  const seedTxn = db.transaction(() => {
    for (let i = 0; i < products; i++) {
      const price = 20 + (i % 80)
      const id = insProduct.run(String(6281000000000 + i), `صنف ${i}`, `Item ${i}`, `Substance ${i}`, price, price - 6, now, now).lastInsertRowid
      insBatch.run(id, `B${i}`, '2027-12-31', 100000, price - 6, supplierId, now, now)
      productIds.push(id)
    }
  })
  seedTxn()

  const insSale = db.prepare(`INSERT INTO sales (invoice_no, created_at, subtotal, discount, tax_amount, total, paid, change_amount, payment_method, status)
    VALUES (?, ?, ?, 0, 0, ?, ?, 0, 'cash', 'completed')`)
  const insItem = db.prepare(`INSERT INTO sale_items (sale_id, product_id, product_name, unit, qty, unit_price, unit_cost, discount, line_total, returned_qty)
    VALUES (?, ?, ?, 'علبة', ?, ?, ?, 0, ?, 0)`)
  const insAlloc = db.prepare('INSERT INTO sale_batch_alloc (sale_item_id, batch_id, qty, unit_cost) VALUES (?, ?, ?, ?)')
  const batchFor = new Map(productIds.map((id, i) => [id, i + 1]))
  const perSale = Math.max(1, Math.round(lines / sales))

  const seed = timeIt('seed_sales', () => {
    const txn = db.transaction(() => {
      for (let s = 0; s < sales; s++) {
        const day = new Date(Date.now() - (s % 30) * 864e5)
        const at = stamp(day)
        let total = 0
        const saleId = insSale.run(`INV-${pad(s + 1, 6)}`, at, 0, 0, 0).lastInsertRowid
        for (let l = 0; l < perSale; l++) {
          const productId = productIds[(s * 7 + l * 13) % productIds.length]
          const price = 20 + (productIds.indexOf(productId) % 80)
          const qty = 1 + (l % 3)
          total += price * qty
          const itemId = insItem.run(saleId, productId, `صنف ${productId - 1}`, qty, price, price - 6, price * qty).lastInsertRowid
          insAlloc.run(itemId, batchFor.get(productId), qty, price - 6)
        }
        db.prepare('UPDATE sales SET subtotal = ?, total = ?, paid = ? WHERE id = ?').run(total, total, total, saleId)
      }
    })
    txn()
    return sales * perSale
  })

  const search = timeIt('barcode_lookup', () => api.searchPos({ q: '6281000000007', limit: 1 })[0])
  const searchName = timeIt('name_search', () => api.searchPos({ q: 'صنف 1', limit: 24 }).length)

  const sale = timeIt('checkout_3_lines', () => api.createSale({
    items: [
      { product_id: productIds[0], qty: 2 },
      { product_id: productIds[1], qty: 1 },
      { product_id: productIds[2], qty: 3 }
    ],
    paid: 500,
    payment_method: 'cash'
  }))

  const dash = timeIt('dashboard', () => api.dashboard())
  const report = timeIt('sales_report_30d', () => api.salesReport({}))
  const top = timeIt('top_products', () => api.topProducts({ limit: 10 }))
  const page = timeIt('sales_page_100', () => api.listSales({ limit: 100 }))

  const counts = {
    sales: db.prepare('SELECT COUNT(*) c FROM sales').get().c,
    saleItems: db.prepare('SELECT COUNT(*) c FROM sale_items').get().c
  }
  db.close()
  for (const suffix of ['', '-wal', '-shm']) fs.rmSync(file + suffix, { force: true })

  return {
    counts,
    timings: [seed, search, searchName, sale, dash, report, top, page].map(t => ({ step: t.label, ms: t.ms }))
  }
}

module.exports = { runBench }
