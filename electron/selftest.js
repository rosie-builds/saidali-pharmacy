'use strict'
const os = require('node:os')
const path = require('node:path')
const fs = require('node:fs')
const { openDatabase } = require('./db')
const { createApi } = require('./api')
const { seedDemoData } = require('./seed')

const results = []
function check (name, fn) {
  try {
    const detail = fn()
    results.push({ name, ok: true, detail })
  } catch (err) {
    results.push({ name, ok: false, error: err.message })
  }
}
function assert (cond, message) {
  if (!cond) throw new Error(message)
}

function runSelfTest () {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'saidali-test-'))
  const file = path.join(dir, 'live.db')
  let db = openDatabase(file)
  const api = createApi({
    db,
    dbFile: file,
    reopen: (tmp) => {
      try { db.close() } catch (e) { /* closed */ }
      fs.rmSync(file, { force: true })
      for (const s of ['-wal', '-shm']) fs.rmSync(file + s, { force: true })
      fs.renameSync(tmp, file)
      db = openDatabase(file)
      return db
    }
  })

  check('seed_demo_data', () => {
    seedDemoData(db, { days: 6 })
    const products = db.prepare('SELECT COUNT(*) c FROM products').get().c
    const sales = db.prepare('SELECT COUNT(*) c FROM sales').get().c
    assert(products === 28, `expected 28 products, got ${products}`)
    assert(sales > 0, 'no sales seeded')
    return { products, sales }
  })

  let saleId = null
  let productId = null
  let batchBefore = 0
  check('sale_deducts_nearest_expiry_batch', () => {
    const product = db.prepare(`SELECT p.id FROM products p WHERE EXISTS
      (SELECT 1 FROM batches b WHERE b.product_id = p.id AND b.qty > 50) LIMIT 1`).get()
    productId = product.id
    const today = new Date().toISOString().slice(0, 10)
    const batches = db.prepare(`SELECT id, qty, expiry_date FROM batches
      WHERE product_id = ? AND qty > 0 AND expiry_date >= ? ORDER BY expiry_date LIMIT 2`).all(productId, today)
    assert(batches.length > 0, 'no batch with stock')
    batchBefore = batches[0].qty
    const res = api.createSale({ items: [{ product_id: productId, qty: 3 }], paid: 1000 })
    saleId = res.sale.id
    const after = db.prepare('SELECT qty FROM batches WHERE id = ?').get(batches[0].id).qty
    assert(after === batchBefore - 3, `batch not reduced: ${batchBefore} -> ${after}`)
    assert(res.items[0].qty === 3, 'sale item missing')
    return { batch: batches[0].id, before: batchBefore, after }
  })

  check('stock_guard_blocks_oversell', () => {
    const product = db.prepare(`SELECT p.id, (SELECT SUM(qty) FROM batches b WHERE b.product_id = p.id) AS stock
      FROM products p ORDER BY stock ASC LIMIT 1`).get()
    let failed = false
    try {
      api.createSale({ items: [{ product_id: product.id, qty: product.stock + 500 }], paid: 0 })
    } catch (err) {
      failed = /غير كافية/.test(err.message)
    }
    assert(failed, 'oversell was not blocked')
    return { product: product.id, stock: product.stock }
  })

  check('return_restocks_batch', () => {
    const sale = api.getSale(saleId)
    const item = sale.items[0]
    const batchId = db.prepare('SELECT batch_id FROM sale_batch_alloc WHERE sale_item_id = ?').get(item.id).batch_id
    const before = db.prepare('SELECT qty FROM batches WHERE id = ?').get(batchId).qty
    const res = api.returnSale({ sale_id: saleId, items: [{ sale_item_id: item.id, qty: 2 }], reason: 'اختبار', restock: true })
    const after = db.prepare('SELECT qty FROM batches WHERE id = ?').get(batchId).qty
    assert(after === before + 2, `return did not restock: ${before} -> ${after}`)
    assert(res.sale.sale.status === 'partial_return', 'sale status not updated')
    return { before, after, status: res.sale.sale.status }
  })

  check('fefo_skips_expired_batches', () => {
    const today = new Date().toISOString().slice(0, 10)
    const expired = db.prepare(`SELECT id, qty FROM batches WHERE expiry_date < ? AND qty > 0 LIMIT 1`).get(today)
    if (!expired) return 'no expired batch in seed'
    const product = db.prepare('SELECT product_id FROM batches WHERE id = ?').get(expired.id).product_id
    const res = api.createSale({ items: [{ product_id: product, qty: 1 }], paid: 100 })
    const usedExpired = db.prepare('SELECT 1 FROM sale_batch_alloc a JOIN sale_items i ON i.id = a.sale_item_id WHERE i.sale_id = ? AND a.batch_id = ?')
      .get(res.sale.id, expired.id)
    assert(!usedExpired, 'sale consumed an expired batch')
    return { expiredBatch: expired.id }
  })

  check('backup_export_and_restore', () => {
    const backup = path.join(dir, 'backup.json')
    const exported = api.exportBackup(backup)
    assert(fs.existsSync(backup), 'backup file missing')
    const beforeSales = db.prepare('SELECT COUNT(*) c FROM sales').get().c
    db.prepare('DELETE FROM return_items').run()
    db.prepare('DELETE FROM returns').run()
    db.prepare('DELETE FROM sale_batch_alloc').run()
    db.prepare('DELETE FROM sale_items').run()
    db.prepare('DELETE FROM sales').run()
    assert(db.prepare('SELECT COUNT(*) c FROM sales').get().c === 0, 'delete failed')
    const restored = api.importBackup(backup)
    const afterSales = db.prepare('SELECT COUNT(*) c FROM sales').get().c
    assert(afterSales === beforeSales, `restore mismatch ${afterSales} vs ${beforeSales}`)
    assert(restored.ok, 'import not ok')
    return { tables: Object.keys(exported.counts).length, sales: afterSales }
  })

  check('bad_backup_is_rejected_and_live_data_survives', () => {
    const bad = path.join(dir, 'bad.json')
    fs.writeFileSync(bad, JSON.stringify({ app: 'something-else', tables: {} }))
    const before = db.prepare('SELECT COUNT(*) c FROM sales').get().c
    let failed = false
    try { api.importBackup(bad) } catch (err) { failed = true }
    const after = db.prepare('SELECT COUNT(*) c FROM sales').get().c
    assert(failed, 'invalid backup was accepted')
    assert(before === after, 'live data changed after a rejected import')
    const truncated = path.join(dir, 'truncated.json')
    fs.writeFileSync(truncated, '{"app":"saidali-pharmacy","tables":{"products":[],"sales":[]}')
    let failed2 = false
    try { api.importBackup(truncated) } catch (err) { failed2 = true }
    assert(failed2, 'malformed JSON was accepted')
    return { sales: after }
  })

  check('csv_roundtrip', () => {
    const csv = path.join(dir, 'products.csv')
    const exported = api.exportCsv({ type: 'products', filePath: csv })
    const before = db.prepare('SELECT COUNT(*) c FROM products').get().c
    const res = api.importProductsCsv(csv)
    const after = db.prepare('SELECT COUNT(*) c FROM products').get().c
    assert(after === before, `csv import duplicated rows: ${before} -> ${after}`)
    assert(res.updated === before, `expected ${before} updates, got ${res.updated}`)
    return { rows: exported.rows, updated: res.updated, inserted: res.inserted }
  })

  check('expiry_write_off_records_loss', () => {
    const today = new Date().toISOString().slice(0, 10)
    const expired = db.prepare('SELECT id FROM batches WHERE expiry_date < ? AND qty > 0').all(today)
    if (!expired.length) return 'no expired batches'
    const res = api.writeOffExpired({ batch_ids: expired.map(e => e.id) })
    const losses = api.expiryLosses({})
    assert(losses.total > 0, 'no loss recorded')
    return { batches: expired.length, value: res.value, total: losses.total }
  })

  check('dashboard_and_reports', () => {
    const dash = api.dashboard()
    const rep = api.salesReport({})
    assert(Array.isArray(dash.series), 'dashboard series missing')
    assert(rep.totals.revenue >= 0, 'report totals missing')
    return { seriesDays: dash.series.length, revenue: rep.totals.revenue, profit: rep.totals.profit }
  })

  check('supplier_ledger_balances', () => {
    const balances = api.supplierBalances()
    assert(balances.length >= 3, 'suppliers missing')
    const ledger = api.supplierLedger(balances[0].id)
    assert(Array.isArray(ledger.rows), 'ledger rows missing')
    return { suppliers: balances.length, ledgerRows: ledger.rows.length, balance: balances[0].balance }
  })

  db.close()
  fs.rmSync(dir, { recursive: true, force: true })
  const passed = results.filter(r => r.ok).length
  return { passed, failed: results.length - passed, results }
}

module.exports = { runSelfTest }
