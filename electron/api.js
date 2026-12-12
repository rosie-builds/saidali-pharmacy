'use strict'
const fs = require('node:fs')
const path = require('node:path')
const { allocateFefo, applyAllocations } = require('./stock')
const { seedDemoData } = require('./seed')
const { openDatabase } = require('./db')

const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100
const pad = (n, w = 2) => String(n).padStart(w, '0')

function stamp (d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}
function todayStr () { return stamp().slice(0, 10) }
function addDays (iso, days) {
  const d = new Date(iso.slice(0, 10) + 'T12:00:00')
  d.setDate(d.getDate() + days)
  return d.toISOString().slice(0, 10)
}

function createApi ({ db, dbFile, reopen }) {
  const state = { db }

  const getSettings = () => {
    const rows = state.db.prepare('SELECT key, value FROM settings').all()
    const out = {}
    for (const r of rows) out[r.key] = r.value
    return out
  }

  const nextInvoice = (prefix, table) => {
    const row = state.db.prepare(`SELECT COALESCE(MAX(id),0)+1 AS n FROM ${table}`).get()
    return `${prefix}-${pad(row.n, 5)}`
  }

  // ---------------------------------------------------------------- products
  const PRODUCT_SELECT = `
    SELECT p.id, p.barcode, p.trade_name_ar, p.trade_name_en, p.scientific_name, p.category_id,
           p.unit, p.price, p.cost_price, p.reorder_level, p.notes, p.is_active, p.created_at,
           c.name_ar AS category_ar, c.name_en AS category_en,
           (SELECT COALESCE(SUM(b.qty),0) FROM batches b WHERE b.product_id = p.id) AS stock,
           (SELECT MIN(b.expiry_date) FROM batches b WHERE b.product_id = p.id AND b.qty > 0) AS nearest_expiry
    FROM products p LEFT JOIN categories c ON c.id = p.category_id`

  function listProducts ({ q = '', categoryId = null, filter = 'all', limit = 100, offset = 0 } = {}) {
    const where = []
    const params = []
    const term = (q || '').trim()
    if (term) {
      where.push('(p.barcode LIKE ? OR p.trade_name_ar LIKE ? OR p.trade_name_en LIKE ? OR p.scientific_name LIKE ?)')
      const like = `%${term}%`
      params.push(like, like, like, like)
    }
    if (categoryId) { where.push('p.category_id = ?'); params.push(categoryId) }
    if (filter === 'low') {
      where.push(`(SELECT COALESCE(SUM(b.qty),0) FROM batches b WHERE b.product_id = p.id) <= p.reorder_level`)
    }
    if (filter === 'expiring') {
      where.push(`EXISTS (SELECT 1 FROM batches b WHERE b.product_id = p.id AND b.qty > 0
                   AND b.expiry_date IS NOT NULL AND b.expiry_date <= ?)`)
      params.push(addDays(todayStr(), 60))
    }
    if (filter === 'expired') {
      where.push(`EXISTS (SELECT 1 FROM batches b WHERE b.product_id = p.id AND b.qty > 0
                   AND b.expiry_date IS NOT NULL AND b.expiry_date < ?)`)
      params.push(todayStr())
    }
    if (filter === 'inactive') where.push('p.is_active = 0')
    else if (filter !== 'all') where.push('p.is_active = 1')

    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : ''
    const total = state.db.prepare(`SELECT COUNT(*) AS c FROM products p ${whereSql}`).get(...params).c
    const rows = state.db.prepare(`${PRODUCT_SELECT} ${whereSql}
      ORDER BY (p.trade_name_ar COLLATE NOCASE) LIMIT ? OFFSET ?`).all(...params, limit, offset)
    return { total, rows }
  }

  function getProduct (id) {
    const product = state.db.prepare(`${PRODUCT_SELECT} WHERE p.id = ?`).get(id)
    if (!product) throw new Error('المنتج غير موجود')
    const batches = state.db.prepare(`
      SELECT b.*, s.name AS supplier_name
      FROM batches b LEFT JOIN suppliers s ON s.id = b.supplier_id
      WHERE b.product_id = ? ORDER BY (b.expiry_date IS NULL), b.expiry_date ASC, b.id ASC`).all(id)
    const movements = state.db.prepare(`
      SELECT m.*, b.batch_no FROM stock_movements m LEFT JOIN batches b ON b.id = m.batch_id
      WHERE m.product_id = ? ORDER BY m.id DESC LIMIT 40`).all(id)
    return { product, batches, movements }
  }

  function saveProduct (payload) {
    const p = payload || {}
    if (!p.trade_name_ar || !String(p.trade_name_ar).trim()) throw new Error('الاسم التجاري مطلوب')
    const price = r2(p.price)
    if (price < 0) throw new Error('السعر غير صحيح')
    const now = stamp()
    const barcode = p.barcode ? String(p.barcode).trim() : null
    try {
      if (p.id) {
        state.db.prepare(`UPDATE products SET barcode=?, trade_name_ar=?, trade_name_en=?, scientific_name=?,
          category_id=?, unit=?, price=?, cost_price=?, reorder_level=?, notes=?, is_active=?, updated_at=?
          WHERE id=?`).run(barcode || null, String(p.trade_name_ar).trim(), p.trade_name_en || null,
          p.scientific_name || null, p.category_id || null, p.unit || 'علبة', price, r2(p.cost_price),
          Number(p.reorder_level) || 0, p.notes || null, p.is_active === 0 ? 0 : 1, now, p.id)
        return { id: p.id }
      }
      const info = state.db.prepare(`INSERT INTO products
        (barcode, trade_name_ar, trade_name_en, scientific_name, category_id, unit, price, cost_price,
         reorder_level, notes, is_active, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(barcode || null, String(p.trade_name_ar).trim(),
        p.trade_name_en || null, p.scientific_name || null, p.category_id || null, p.unit || 'علبة', price,
        r2(p.cost_price), Number(p.reorder_level) || 0, p.notes || null, p.is_active === 0 ? 0 : 1, now, now)
      return { id: info.lastInsertRowid }
    } catch (err) {
      if (String(err.message).includes('UNIQUE') && String(err.message).includes('barcode')) {
        throw new Error('الباركود مستخدم بالفعل لمنتج آخر')
      }
      throw err
    }
  }

  function deleteProduct (id) {
    const used = state.db.prepare('SELECT COUNT(*) AS c FROM sale_items WHERE product_id = ?').get(id).c
    if (used > 0) {
      state.db.prepare('UPDATE products SET is_active = 0, updated_at = ? WHERE id = ?').run(stamp(), id)
      return { archived: true }
    }
    state.db.prepare('DELETE FROM products WHERE id = ?').run(id)
    return { deleted: true }
  }

  function findByBarcode (barcode) {
    const code = String(barcode || '').trim()
    if (!code) return null
    return state.db.prepare(`${PRODUCT_SELECT} WHERE p.barcode = ? AND p.is_active = 1`).get(code) || null
  }

  function searchPos ({ q = '', limit = 24 } = {}) {
    const term = String(q || '').trim()
    if (!term) {
      const rows = state.db.prepare(`${PRODUCT_SELECT} WHERE p.is_active = 1
        AND (SELECT COALESCE(SUM(b.qty),0) FROM batches b WHERE b.product_id = p.id) > 0
        ORDER BY p.trade_name_ar LIMIT ?`).all(limit)
      return rows
    }
    const exact = state.db.prepare(`${PRODUCT_SELECT} WHERE p.is_active = 1 AND p.barcode = ?`).get(term)
    const like = `%${term}%`
    const rows = state.db.prepare(`${PRODUCT_SELECT} WHERE p.is_active = 1
      AND (p.barcode LIKE ? OR p.trade_name_ar LIKE ? OR p.trade_name_en LIKE ? OR p.scientific_name LIKE ?)
      ORDER BY (p.barcode = ?) DESC, (p.trade_name_ar LIKE ?) DESC, p.trade_name_ar LIMIT ?`)
      .all(like, like, like, like, term, `${term}%`, limit)
    if (exact && !rows.some(r => r.id === exact.id)) rows.unshift(exact)
    return rows
  }

  function listCategories () {
    return state.db.prepare(`SELECT c.*, (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id) AS products
      FROM categories c ORDER BY c.name_ar`).all()
  }

  function saveCategory (payload) {
    const p = payload || {}
    if (!p.name_ar) throw new Error('اسم التصنيف مطلوب')
    if (p.id) {
      state.db.prepare('UPDATE categories SET name_ar=?, name_en=? WHERE id=?').run(p.name_ar, p.name_en || p.name_ar, p.id)
      return { id: p.id }
    }
    const info = state.db.prepare('INSERT INTO categories(name_ar, name_en, created_at) VALUES (?,?,?)')
      .run(p.name_ar, p.name_en || p.name_ar, stamp())
    return { id: info.lastInsertRowid }
  }

  // ----------------------------------------------------------------- batches
  function addBatch (payload) {
    const b = payload || {}
    if (!b.product_id) throw new Error('اختر المنتج')
    const qty = Number(b.qty) || 0
    if (qty <= 0) throw new Error('الكمية يجب أن تكون أكبر من صفر')
    const now = stamp()
    const info = state.db.prepare(`INSERT INTO batches
      (product_id, batch_no, expiry_date, qty, cost_price, supplier_id, received_at, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(b.product_id, b.batch_no || null, b.expiry_date || null, qty,
      r2(b.cost_price), b.supplier_id || null, now, now)
    state.db.prepare(`INSERT INTO stock_movements
      (product_id, batch_id, qty_change, reason, ref_type, ref_id, note, created_at)
      VALUES (?, ?, ?, 'manual_add', 'batch', ?, ?, ?)`).run(b.product_id, info.lastInsertRowid, qty,
      info.lastInsertRowid, b.note || null, now)
    return { id: info.lastInsertRowid }
  }

  function adjustStock (payload) {
    const a = payload || {}
    if (!a.batch_id) throw new Error('اختر الدفعة')
    const change = Number(a.qty_change) || 0
    if (!change) throw new Error('حدد كمية التعديل')
    if (!a.reason) throw new Error('سبب التعديل مطلوب')
    const batch = state.db.prepare('SELECT * FROM batches WHERE id = ?').get(a.batch_id)
    if (!batch) throw new Error('الدفعة غير موجودة')
    if (batch.qty + change < 0) throw new Error('لا يمكن أن يصبح رصيد الدفعة بالسالب')
    const now = stamp()
    const run = state.db.transaction(() => {
      state.db.prepare('UPDATE batches SET qty = qty + ? WHERE id = ?').run(change, a.batch_id)
      state.db.prepare(`INSERT INTO stock_movements
        (product_id, batch_id, qty_change, reason, ref_type, ref_id, note, created_at)
        VALUES (?, ?, ?, ?, 'adjustment', NULL, ?, ?)`).run(batch.product_id, a.batch_id, change,
        a.reason, a.note || null, now)
    })
    run()
    return { ok: true }
  }

  function listBatches ({ filter = 'all', days = 60, limit = 300 } = {}) {
    const today = todayStr()
    let where = 'WHERE b.qty > 0'
    const params = []
    if (filter === 'expired') { where += ' AND b.expiry_date IS NOT NULL AND b.expiry_date < ?'; params.push(today) }
    if (filter === 'expiring') {
      where += ' AND b.expiry_date IS NOT NULL AND b.expiry_date >= ? AND b.expiry_date <= ?'
      params.push(today, addDays(today, Number(days) || 60))
    }
    if (filter === 'empty') where = 'WHERE b.qty <= 0'
    const rows = state.db.prepare(`
      SELECT b.*, p.trade_name_ar, p.trade_name_en, p.barcode, p.unit, p.price, p.reorder_level,
             s.name AS supplier_name,
             CAST(julianday(b.expiry_date) - julianday(?) AS INTEGER) AS days_left,
             ROUND(b.qty * b.cost_price, 2) AS value
      FROM batches b JOIN products p ON p.id = b.product_id
      LEFT JOIN suppliers s ON s.id = b.supplier_id
      ${where}
      ORDER BY (b.expiry_date IS NULL), b.expiry_date ASC LIMIT ?`).all(today, ...params, limit)
    return rows
  }

  // ------------------------------------------------------------------- sales
  function createSale (payload) {
    const s = payload || {}
    const rawItems = Array.isArray(s.items) ? s.items : []
    if (!rawItems.length) throw new Error('السلة فارغة — أضف منتجًا أولًا')
    const db = state.db
    const settings = getSettings()
    const taxRate = Number(s.tax_rate != null ? s.tax_rate : (settings.tax_rate || 0)) || 0
    const createdAt = s.created_at ? stamp(new Date(s.created_at)) : stamp()
    const today = createdAt.slice(0, 10)

    const run = db.transaction(() => {
      const prepared = []
      let subtotal = 0
      let itemDiscounts = 0
      for (const it of rawItems) {
        const product = db.prepare('SELECT * FROM products WHERE id = ?').get(it.product_id)
        if (!product) throw new Error('أحد المنتجات في السلة لم يعد موجودًا')
        const qty = Math.floor(Number(it.qty) || 0)
        if (qty <= 0) throw new Error(`كمية غير صحيحة للمنتج ${product.trade_name_ar}`)
        const unitPrice = r2(it.unit_price != null ? it.unit_price : product.price)
        const lineDiscount = r2(it.discount || 0)
        const lineTotal = r2(unitPrice * qty - lineDiscount)
        const plan = allocateFefo(db, product.id, qty, today)
        if (plan.missing > 0) {
          const available = qty - plan.missing
          throw new Error(`الكمية غير كافية لـ ${product.trade_name_ar} — المتاح ${available} فقط`)
        }
        subtotal = r2(subtotal + unitPrice * qty)
        itemDiscounts = r2(itemDiscounts + lineDiscount)
        prepared.push({ product, qty, unitPrice, lineDiscount, lineTotal, allocations: plan.allocations })
      }

      const orderDiscount = r2(s.discount || 0)
      const discount = r2(orderDiscount + itemDiscounts)
      const taxable = r2(subtotal - discount)
      const taxAmount = r2(taxable * taxRate / 100)
      const total = r2(taxable + taxAmount)
      const paid = r2(s.paid != null ? s.paid : total)
      const change = r2(Math.max(0, paid - total))

      const invoiceNo = nextInvoice('INV', 'sales')
      const saleId = db.prepare(`INSERT INTO sales
        (invoice_no, created_at, subtotal, discount, tax_rate, tax_amount, total, paid, change_amount,
         payment_method, customer_name, note, status, refund_total)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'completed', 0)`).run(
        invoiceNo, createdAt, subtotal, discount, taxRate, taxAmount, total, paid, change,
        s.payment_method || 'cash', s.customer_name || null, s.note || null).lastInsertRowid

      const insItem = db.prepare(`INSERT INTO sale_items
        (sale_id, product_id, product_name, barcode, unit, qty, unit_price, unit_cost, discount, line_total, returned_qty)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`)
      const insAlloc = db.prepare('INSERT INTO sale_batch_alloc (sale_item_id, batch_id, qty, unit_cost) VALUES (?, ?, ?, ?)')

      for (const line of prepared) {
        const unitCost = line.allocations.length ? line.allocations[0].unit_cost : line.product.cost_price
        const itemId = insItem.run(saleId, line.product.id, line.product.trade_name_ar, line.product.barcode,
          line.product.unit, line.qty, line.unitPrice, unitCost, line.lineDiscount, line.lineTotal).lastInsertRowid
        for (const a of line.allocations) insAlloc.run(itemId, a.batch_id, a.qty, a.unit_cost)
        applyAllocations(db, line.product.id, line.allocations, 'sale', 'sale', saleId, createdAt)
      }
      return saleId
    })

    const saleId = run()
    return getSale(saleId)
  }

  function getSale (id) {
    const sale = state.db.prepare('SELECT * FROM sales WHERE id = ?').get(id)
    if (!sale) throw new Error('الفاتورة غير موجودة')
    const items = state.db.prepare(`SELECT i.*,
        (SELECT GROUP_CONCAT(b.batch_no, ' • ') FROM sale_batch_alloc a JOIN batches b ON b.id = a.batch_id WHERE a.sale_item_id = i.id) AS batches,
        (SELECT MIN(b.expiry_date) FROM sale_batch_alloc a JOIN batches b ON b.id = a.batch_id WHERE a.sale_item_id = i.id) AS expiry_date
      FROM sale_items i WHERE i.sale_id = ? ORDER BY i.id`).all(id)
    const returns = state.db.prepare(`SELECT r.*, (SELECT COUNT(*) FROM return_items ri WHERE ri.return_id = r.id) AS lines
      FROM returns r WHERE r.sale_id = ? ORDER BY r.id DESC`).all(id)
    return { sale, items, returns, settings: getSettings() }
  }

  function listSales ({ from = null, to = null, q = '', limit = 100, offset = 0 } = {}) {
    const where = []
    const params = []
    if (from) { where.push('s.created_at >= ?'); params.push(from) }
    if (to) { where.push('s.created_at <= ?'); params.push(to + 'T23:59:59') }
    if (q) {
      where.push('(s.invoice_no LIKE ? OR s.customer_name LIKE ?)')
      params.push(`%${q}%`, `%${q}%`)
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : ''
    const total = state.db.prepare(`SELECT COUNT(*) AS c FROM sales s ${whereSql}`).get(...params).c
    const rows = state.db.prepare(`
      SELECT s.*, (SELECT COALESCE(SUM(qty),0) FROM sale_items i WHERE i.sale_id = s.id) AS units,
             (SELECT COUNT(*) FROM sale_items i WHERE i.sale_id = s.id) AS lines
      FROM sales s ${whereSql} ORDER BY s.id DESC LIMIT ? OFFSET ?`).all(...params, limit, offset)
    const sum = state.db.prepare(`SELECT COALESCE(SUM(s.total),0) AS revenue,
        COALESCE(SUM(s.refund_total),0) AS refunds, COUNT(*) AS count FROM sales s ${whereSql}`).get(...params)
    return { total, rows, summary: sum }
  }

  function returnSale (payload) {
    const p = payload || {}
    if (!p.sale_id) throw new Error('الفاتورة غير محددة')
    const lines = (p.items || []).filter(x => Number(x.qty) > 0)
    if (!lines.length) throw new Error('حدد الكميات المرتجعة')
    const db = state.db
    const createdAt = stamp()
    const run = db.transaction(() => {
      const sale = db.prepare('SELECT * FROM sales WHERE id = ?').get(p.sale_id)
      if (!sale) throw new Error('الفاتورة غير موجودة')
      let total = 0
      const prepared = []
      for (const line of lines) {
        const item = db.prepare('SELECT * FROM sale_items WHERE id = ? AND sale_id = ?').get(line.sale_item_id, p.sale_id)
        if (!item) throw new Error('بند غير موجود في الفاتورة')
        const qty = Math.floor(Number(line.qty))
        const remaining = item.qty - item.returned_qty
        if (qty > remaining) throw new Error(`الكمية المرتجعة أكبر من المتبقي في ${item.product_name}`)
        const lineTotal = r2(qty * item.unit_price - (item.qty ? (item.discount / item.qty) * qty : 0))
        total = r2(total + lineTotal)
        prepared.push({ item, qty, lineTotal })
      }
      const returnId = db.prepare('INSERT INTO returns (sale_id, created_at, total, reason, restock) VALUES (?, ?, ?, ?, ?)')
        .run(p.sale_id, createdAt, total, p.reason || null, p.restock === false ? 0 : 1).lastInsertRowid
      for (const line of prepared) {
        db.prepare('INSERT INTO return_items (return_id, sale_item_id, product_id, qty, unit_price, total) VALUES (?, ?, ?, ?, ?, ?)')
          .run(returnId, line.item.id, line.item.product_id, line.qty, line.item.unit_price, line.lineTotal)
        db.prepare('UPDATE sale_items SET returned_qty = returned_qty + ? WHERE id = ?').run(line.qty, line.item.id)
        if (p.restock !== false && line.item.product_id) {
          const alloc = db.prepare(`SELECT * FROM sale_batch_alloc WHERE sale_item_id = ? ORDER BY id LIMIT 1`).get(line.item.id)
          if (alloc && alloc.batch_id) {
            db.prepare('UPDATE batches SET qty = qty + ? WHERE id = ?').run(line.qty, alloc.batch_id)
            db.prepare(`INSERT INTO stock_movements (product_id, batch_id, qty_change, reason, ref_type, ref_id, note, created_at)
              VALUES (?, ?, ?, 'return', 'return', ?, ?, ?)`).run(line.item.product_id, alloc.batch_id, line.qty, returnId, p.reason || null, createdAt)
          }
        }
      }
      db.prepare('UPDATE sales SET refund_total = ROUND(refund_total + ?, 2) WHERE id = ?').run(total, p.sale_id)
      const all = db.prepare('SELECT SUM(returned_qty) AS r, SUM(qty) AS q FROM sale_items WHERE sale_id = ?').get(p.sale_id)
      const status = (all.r || 0) >= (all.q || 0) ? 'returned' : 'partial_return'
      db.prepare('UPDATE sales SET status = ? WHERE id = ?').run(status, p.sale_id)
      return returnId
    })
    const returnId = run()
    return { return_id: returnId, sale: getSale(p.sale_id) }
  }
  // --------------------------------------------------------------- purchases
  function listPurchases ({ from = null, to = null, q = '', limit = 100, offset = 0 } = {}) {
    const where = []
    const params = []
    if (from) { where.push('p.created_at >= ?'); params.push(from) }
    if (to) { where.push('p.created_at <= ?'); params.push(to + 'T23:59:59') }
    if (q) { where.push('(p.invoice_no LIKE ? OR s.name LIKE ?)'); params.push(`%${q}%`, `%${q}%`) }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : ''
    const total = state.db.prepare(`SELECT COUNT(*) AS c FROM purchases p JOIN suppliers s ON s.id = p.supplier_id ${whereSql}`)
      .get(...params).c
    const rows = state.db.prepare(`
      SELECT p.*, s.name AS supplier_name,
             (SELECT COALESCE(SUM(qty),0) FROM purchase_items i WHERE i.purchase_id = p.id) AS units
      FROM purchases p JOIN suppliers s ON s.id = p.supplier_id
      ${whereSql} ORDER BY p.id DESC LIMIT ? OFFSET ?`).all(...params, limit, offset)
    return { total, rows }
  }

  function getPurchase (id) {
    const purchase = state.db.prepare(`SELECT p.*, s.name AS supplier_name, s.phone AS supplier_phone
      FROM purchases p JOIN suppliers s ON s.id = p.supplier_id WHERE p.id = ?`).get(id)
    if (!purchase) throw new Error('فاتورة الشراء غير موجودة')
    const items = state.db.prepare(`SELECT i.*, pr.trade_name_ar, pr.unit, b.batch_no
      FROM purchase_items i JOIN products pr ON pr.id = i.product_id
      LEFT JOIN batches b ON b.id = i.batch_id WHERE i.purchase_id = ? ORDER BY i.id`).all(id)
    return { purchase, items }
  }

  function createPurchase (payload) {
    const p = payload || {}
    if (!p.supplier_id) throw new Error('اختر المورد')
    const items = (p.items || []).filter(i => Number(i.qty) > 0)
    if (!items.length) throw new Error('أضف منتجًا واحدًا على الأقل')
    const db = state.db
    const createdAt = p.created_at ? stamp(new Date(p.created_at)) : stamp()
    const run = db.transaction(() => {
      const supplier = db.prepare('SELECT * FROM suppliers WHERE id = ?').get(p.supplier_id)
      if (!supplier) throw new Error('المورد غير موجود')
      let subtotal = 0
      const rows = items.map(i => {
        const product = db.prepare('SELECT * FROM products WHERE id = ?').get(i.product_id)
        if (!product) throw new Error('منتج غير موجود في فاتورة الشراء')
        const qty = Math.floor(Number(i.qty))
        const cost = r2(i.unit_cost != null ? i.unit_cost : product.cost_price)
        const line = r2(qty * cost)
        subtotal = r2(subtotal + line)
        return { product, qty, cost, line, expiry: i.expiry_date || null, batchNo: i.batch_no || null }
      })
      const discount = r2(p.discount || 0)
      const total = r2(subtotal - discount)
      const paid = r2(p.paid || 0)
      const invoiceNo = p.invoice_no || nextInvoice('PUR', 'purchases')
      const purchaseId = db.prepare(`INSERT INTO purchases
        (invoice_no, supplier_id, created_at, subtotal, discount, total, paid, note, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'received')`)
        .run(invoiceNo, p.supplier_id, createdAt, subtotal, discount, total, paid, p.note || null).lastInsertRowid

      const insItem = db.prepare(`INSERT INTO purchase_items
        (purchase_id, product_id, batch_id, qty, unit_cost, line_total, expiry_date) VALUES (?, ?, ?, ?, ?, ?, ?)`)
      const insBatch = db.prepare(`INSERT INTO batches
        (product_id, batch_no, expiry_date, qty, cost_price, supplier_id, received_at, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
      const insMove = db.prepare(`INSERT INTO stock_movements
        (product_id, batch_id, qty_change, reason, ref_type, ref_id, note, created_at)
        VALUES (?, ?, ?, 'purchase', 'purchase', ?, ?, ?)`)

      for (const r of rows) {
        const batchId = insBatch.run(r.product.id, r.batchNo || `PUR${purchaseId}-${r.product.id}`, r.expiry,
          r.qty, r.cost, p.supplier_id, createdAt, createdAt).lastInsertRowid
        insItem.run(purchaseId, r.product.id, batchId, r.qty, r.cost, r.line, r.expiry)
        insMove.run(r.product.id, batchId, r.qty, purchaseId, `شراء ${invoiceNo}`, createdAt)
        db.prepare('UPDATE products SET cost_price = ?, updated_at = ? WHERE id = ?').run(r.cost, createdAt, r.product.id)
      }
      return purchaseId
    })
    return getPurchase(run())
  }

  function payPurchase (payload) {
    const p = payload || {}
    const purchase = state.db.prepare('SELECT * FROM purchases WHERE id = ?').get(p.purchase_id)
    if (!purchase) throw new Error('فاتورة الشراء غير موجودة')
    const amount = r2(p.amount)
    if (!amount) throw new Error('حدد المبلغ')
    state.db.prepare('UPDATE purchases SET paid = ROUND(paid + ?, 2) WHERE id = ?').run(amount, p.purchase_id)
    return getPurchase(p.purchase_id)
  }
  // --------------------------------------------------------------- suppliers
  function supplierBalances () {
    return state.db.prepare(`
      SELECT s.*,
        COALESCE((SELECT SUM(total) FROM purchases p WHERE p.supplier_id = s.id), 0) AS purchases_total,
        COALESCE((SELECT SUM(paid) FROM purchases p WHERE p.supplier_id = s.id), 0) AS purchases_paid,
        COALESCE((SELECT SUM(amount) FROM supplier_payments sp WHERE sp.supplier_id = s.id), 0) AS payments_total,
        ROUND(s.opening_balance
          + COALESCE((SELECT SUM(total) FROM purchases p WHERE p.supplier_id = s.id), 0)
          - COALESCE((SELECT SUM(paid) FROM purchases p WHERE p.supplier_id = s.id), 0)
          - COALESCE((SELECT SUM(amount) FROM supplier_payments sp WHERE sp.supplier_id = s.id), 0), 2) AS balance,
        (SELECT COUNT(*) FROM purchases p WHERE p.supplier_id = s.id) AS invoices
      FROM suppliers s ORDER BY s.name`).all()
  }

  function saveSupplier (payload) {
    const s = payload || {}
    if (!s.name || !String(s.name).trim()) throw new Error('اسم المورد مطلوب')
    if (s.id) {
      state.db.prepare('UPDATE suppliers SET name=?, phone=?, address=?, notes=?, opening_balance=? WHERE id=?')
        .run(String(s.name).trim(), s.phone || null, s.address || null, s.notes || null, r2(s.opening_balance), s.id)
      return { id: s.id }
    }
    const info = state.db.prepare('INSERT INTO suppliers (name, phone, address, notes, opening_balance, created_at) VALUES (?,?,?,?,?,?)')
      .run(String(s.name).trim(), s.phone || null, s.address || null, s.notes || null, r2(s.opening_balance), stamp())
    return { id: info.lastInsertRowid }
  }

  function deleteSupplier (id) {
    const used = state.db.prepare('SELECT COUNT(*) AS c FROM purchases WHERE supplier_id = ?').get(id).c
    if (used) throw new Error('لا يمكن حذف مورد له فواتير شراء')
    state.db.prepare('DELETE FROM suppliers WHERE id = ?').run(id)
    return { deleted: true }
  }

  function paySupplier (payload) {
    const p = payload || {}
    const amount = r2(p.amount)
    if (!amount) throw new Error('حدد المبلغ المدفوع')
    state.db.prepare('INSERT INTO supplier_payments (supplier_id, created_at, amount, method, note) VALUES (?,?,?,?,?)')
      .run(p.supplier_id, stamp(), amount, p.method || 'cash', p.note || null)
    return { ok: true }
  }

  function supplierLedger (id) {
    const supplier = state.db.prepare('SELECT * FROM suppliers WHERE id = ?').get(id)
    if (!supplier) throw new Error('المورد غير موجود')
    const rows = []
    if (supplier.opening_balance) {
      rows.push({ date: supplier.created_at, type: 'opening', ref: 'رصيد افتتاحي', debit: r2(supplier.opening_balance), credit: 0 })
    }
    for (const p of state.db.prepare('SELECT * FROM purchases WHERE supplier_id = ? ORDER BY created_at').all(id)) {
      rows.push({ date: p.created_at, type: 'purchase', ref: p.invoice_no, debit: r2(p.total), credit: 0 })
      if (p.paid) rows.push({ date: p.created_at, type: 'payment', ref: `دفعة على ${p.invoice_no}`, debit: 0, credit: r2(p.paid) })
    }
    for (const pay of state.db.prepare('SELECT * FROM supplier_payments WHERE supplier_id = ? ORDER BY created_at').all(id)) {
      rows.push({ date: pay.created_at, type: 'payment', ref: pay.note || 'سداد حساب', debit: 0, credit: r2(pay.amount) })
    }
    rows.sort((a, b) => String(a.date).localeCompare(String(b.date)))
    let balance = 0
    for (const row of rows) { balance = r2(balance + row.debit - row.credit); row.balance = balance }
    return { supplier, rows, balance }
  }
  // ----------------------------------------------------------------- reports
  function dashboard () {
    const today = todayStr()
    const start = today + 'T00:00:00'
    const end = today + 'T23:59:59'
    const db = state.db
    const day = db.prepare(`SELECT COUNT(*) AS invoices, COALESCE(SUM(total),0) AS revenue,
        COALESCE(SUM(refund_total),0) AS refunds, COALESCE(SUM(discount),0) AS discount
      FROM sales WHERE created_at BETWEEN ? AND ?`).get(start, end)
    const profit = db.prepare(`SELECT COALESCE(SUM(i.line_total - i.qty * i.unit_cost),0) AS p
      FROM sale_items i JOIN sales s ON s.id = i.sale_id WHERE s.created_at BETWEEN ? AND ?`).get(start, end).p
    const monthStart = today.slice(0, 8) + '01'
    const month = db.prepare(`SELECT COUNT(*) AS invoices, COALESCE(SUM(total),0) AS revenue
      FROM sales WHERE created_at >= ?`).get(monthStart + 'T00:00:00')
    const counts = {
      products: db.prepare('SELECT COUNT(*) AS c FROM products WHERE is_active = 1').get().c,
      low: db.prepare(`SELECT COUNT(*) AS c FROM products p WHERE p.is_active = 1
        AND (SELECT COALESCE(SUM(qty),0) FROM batches b WHERE b.product_id = p.id) <= p.reorder_level`).get().c,
      expiring: db.prepare(`SELECT COUNT(*) AS c FROM batches WHERE qty > 0 AND expiry_date IS NOT NULL
        AND expiry_date >= ? AND expiry_date <= ?`).get(today, addDays(today, 60)).c,
      expired: db.prepare(`SELECT COUNT(*) AS c FROM batches WHERE qty > 0 AND expiry_date IS NOT NULL AND expiry_date < ?`).get(today).c,
      suppliers: db.prepare('SELECT COUNT(*) AS c FROM suppliers').get().c
    }
    const inventory = db.prepare(`SELECT COALESCE(SUM(b.qty * b.cost_price),0) AS cost,
        COALESCE(SUM(b.qty * p.price),0) AS retail FROM batches b JOIN products p ON p.id = b.product_id`).get()
    const series = db.prepare(`SELECT substr(created_at,1,10) AS day, COUNT(*) AS invoices,
        ROUND(SUM(total),2) AS revenue FROM sales WHERE created_at >= ? GROUP BY day ORDER BY day`).all(addDays(today, -13) + 'T00:00:00')
    const top = db.prepare(`SELECT i.product_name, SUM(i.qty) AS qty, ROUND(SUM(i.line_total),2) AS revenue
      FROM sale_items i JOIN sales s ON s.id = i.sale_id WHERE s.created_at >= ?
      GROUP BY i.product_id, i.product_name ORDER BY revenue DESC LIMIT 5`).all(addDays(today, -30) + 'T00:00:00')
    const recent = db.prepare(`SELECT id, invoice_no, created_at, total, payment_method, status
      FROM sales ORDER BY id DESC LIMIT 6`).all()
    const alertsExpiry = db.prepare(`SELECT b.id, b.batch_no, b.expiry_date, b.qty, p.trade_name_ar,
        CAST(julianday(b.expiry_date) - julianday(?) AS INTEGER) AS days_left
      FROM batches b JOIN products p ON p.id = b.product_id
      WHERE b.qty > 0 AND b.expiry_date IS NOT NULL AND b.expiry_date <= ?
      ORDER BY b.expiry_date ASC LIMIT 5`).all(today, addDays(today, 90))
    const alertsStock = db.prepare(`SELECT p.id, p.trade_name_ar, p.reorder_level,
        (SELECT COALESCE(SUM(qty),0) FROM batches b WHERE b.product_id = p.id) AS stock
      FROM products p WHERE p.is_active = 1
        AND (SELECT COALESCE(SUM(qty),0) FROM batches b WHERE b.product_id = p.id) <= p.reorder_level
      ORDER BY stock ASC LIMIT 5`).all()
    return { day: { ...day, profit: r2(profit) }, month, counts, inventory, series, top, recent, alertsExpiry, alertsStock, today }
  }

  function salesReport ({ from, to } = {}) {
    const db = state.db
    const f = (from || addDays(todayStr(), -29)) + 'T00:00:00'
    const t = (to || todayStr()) + 'T23:59:59'
    const rows = db.prepare(`
      WITH d AS (
        SELECT substr(created_at,1,10) AS day, COUNT(*) AS invoices, SUM(total) AS revenue,
               SUM(discount) AS discount, SUM(refund_total) AS refunds
        FROM sales WHERE created_at BETWEEN ? AND ? GROUP BY day
      ), c AS (
        SELECT substr(s.created_at,1,10) AS day, SUM(i.qty) AS units, SUM(i.qty * i.unit_cost) AS cost
        FROM sale_items i JOIN sales s ON s.id = i.sale_id
        WHERE s.created_at BETWEEN ? AND ? GROUP BY day
      )
      SELECT d.day, d.invoices, COALESCE(c.units,0) AS units, ROUND(d.revenue,2) AS revenue,
             ROUND(d.discount,2) AS discount, ROUND(d.refunds,2) AS refunds,
             ROUND(COALESCE(c.cost,0),2) AS cost, ROUND(d.revenue - COALESCE(c.cost,0),2) AS profit
      FROM d LEFT JOIN c ON c.day = d.day ORDER BY d.day DESC`).all(f, t, f, t)
    const totals = rows.reduce((a, r) => ({
      invoices: a.invoices + r.invoices, units: a.units + r.units, revenue: r2(a.revenue + r.revenue),
      cost: r2(a.cost + r.cost), profit: r2(a.profit + r.profit), discount: r2(a.discount + r.discount),
      refunds: r2(a.refunds + r.refunds)
    }), { invoices: 0, units: 0, revenue: 0, cost: 0, profit: 0, discount: 0, refunds: 0 })
    const byMethod = db.prepare(`SELECT payment_method, COUNT(*) AS invoices, ROUND(SUM(total),2) AS total
      FROM sales WHERE created_at BETWEEN ? AND ? GROUP BY payment_method ORDER BY total DESC`).all(f, t)
    return { rows, totals, byMethod, from: f.slice(0, 10), to: t.slice(0, 10) }
  }

  function topProducts ({ from, to, limit = 10 } = {}) {
    const f = (from || addDays(todayStr(), -29)) + 'T00:00:00'
    const t = (to || todayStr()) + 'T23:59:59'
    return state.db.prepare(`SELECT i.product_id, i.product_name, SUM(i.qty) AS qty,
        ROUND(SUM(i.line_total),2) AS revenue, ROUND(SUM(i.line_total - i.qty * i.unit_cost),2) AS profit
      FROM sale_items i JOIN sales s ON s.id = i.sale_id WHERE s.created_at BETWEEN ? AND ?
      GROUP BY i.product_id, i.product_name ORDER BY revenue DESC LIMIT ?`).all(f, t, limit)
  }

  function expiryLosses ({ from, to } = {}) {
    const f = (from || addDays(todayStr(), -180)) + 'T00:00:00'
    const t = (to || todayStr()) + 'T23:59:59'
    const rows = state.db.prepare(`SELECT m.id, m.created_at, m.reason, m.qty_change, m.note,
        p.trade_name_ar, b.batch_no, b.expiry_date,
        COALESCE(b.cost_price, p.cost_price) AS unit_cost,
        ROUND(ABS(m.qty_change) * COALESCE(b.cost_price, p.cost_price), 2) AS value
      FROM stock_movements m JOIN products p ON p.id = m.product_id
      LEFT JOIN batches b ON b.id = m.batch_id
      WHERE m.reason IN ('expiry','damaged') AND m.created_at BETWEEN ? AND ?
      ORDER BY m.created_at DESC`).all(f, t)
    const total = rows.reduce((a, r) => r2(a + r.value), 0)
    const expiredStock = state.db.prepare(`SELECT b.id, b.batch_no, b.expiry_date, b.qty, p.trade_name_ar,
        ROUND(b.qty * b.cost_price, 2) AS value
      FROM batches b JOIN products p ON p.id = b.product_id
      WHERE b.qty > 0 AND b.expiry_date IS NOT NULL AND b.expiry_date < ? ORDER BY b.expiry_date`).all(todayStr())
    return { rows, total, expiredStock, expiredValue: expiredStock.reduce((a, r) => r2(a + r.value), 0) }
  }

  function writeOffExpired (payload) {
    const p = payload || {}
    const ids = Array.isArray(p.batch_ids) ? p.batch_ids : (p.batch_id ? [p.batch_id] : [])
    if (!ids.length) throw new Error('اختر الدفعات المنتهية')
    const now = stamp()
    const run = state.db.transaction(() => {
      let total = 0
      for (const id of ids) {
        const b = state.db.prepare('SELECT * FROM batches WHERE id = ?').get(id)
        if (!b || b.qty <= 0) continue
        total = r2(total + b.qty * b.cost_price)
        state.db.prepare('UPDATE batches SET qty = 0 WHERE id = ?').run(id)
        state.db.prepare(`INSERT INTO stock_movements (product_id, batch_id, qty_change, reason, ref_type, ref_id, note, created_at)
          VALUES (?, ?, ?, 'expiry', 'writeoff', NULL, ?, ?)`).run(b.product_id, id, -b.qty, p.note || 'إعدام دفعة منتهية', now)
      }
      return total
    })
    return { ok: true, value: run() }
  }

  function saveSettings (payload) {
    const entries = Object.entries(payload || {})
    const up = state.db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
    const run = state.db.transaction(() => { for (const [k, v] of entries) up.run(k, String(v ?? '')) })
    run()
    return getSettings()
  }

  function meta () {
    const db = state.db
    return {
      version: require('../package.json').version,
      dbFile,
      sqlite: db.prepare('select sqlite_version() as v').get().v,
      schemaVersion: db.pragma('user_version', { simple: true }),
      counts: {
        products: db.prepare('SELECT COUNT(*) c FROM products').get().c,
        sales: db.prepare('SELECT COUNT(*) c FROM sales').get().c,
        saleItems: db.prepare('SELECT COUNT(*) c FROM sale_items').get().c,
        batches: db.prepare('SELECT COUNT(*) c FROM batches').get().c
      }
    }
  }

  function loadDemo (reset = true) {
    seedDemoData(state.db, { reset })
    return { ok: true, meta: meta() }
  }
  // ------------------------------------------------------------ backup / csv
  const TABLES = ['settings', 'categories', 'suppliers', 'products', 'batches', 'sales', 'sale_items',
    'sale_batch_alloc', 'purchases', 'purchase_items', 'stock_movements', 'returns', 'return_items', 'supplier_payments']

  function exportBackup (filePath) {
    if (!filePath) throw new Error('حدد مسار الحفظ')
    const tables = {}
    for (const t of TABLES) tables[t] = state.db.prepare(`SELECT * FROM ${t}`).all()
    const payload = {
      app: 'saidali-pharmacy',
      format: 1,
      schema_version: state.db.pragma('user_version', { simple: true }),
      exported_at: stamp(),
      counts: Object.fromEntries(TABLES.map(t => [t, tables[t].length])),
      tables
    }
    fs.writeFileSync(filePath, JSON.stringify(payload), 'utf8')
    return { ok: true, path: filePath, counts: payload.counts }
  }

  function importBackup (filePath) {
    if (!filePath) throw new Error('حدد الملف')
    let data
    try { data = JSON.parse(fs.readFileSync(filePath, 'utf8')) } catch (e) { throw new Error('الملف ليس JSON صالحًا') }
    if (!data || data.app !== 'saidali-pharmacy') throw new Error('هذا الملف ليس نسخة احتياطية من صيدلي')
    if (!data.tables || typeof data.tables !== 'object') throw new Error('الملف لا يحتوي على جداول البيانات')
    if (!Array.isArray(data.tables.products) || !Array.isArray(data.tables.sales)) {
      throw new Error('النسخة الاحتياطية ناقصة (المنتجات أو المبيعات غير موجودة)')
    }
    const tmp = dbFile + '.importing'
    for (const suffix of ['', '-wal', '-shm']) fs.rmSync(tmp + suffix, { force: true })
    const fresh = openDatabase(tmp)
    try {
      fresh.pragma('foreign_keys = OFF')
      const insertAll = fresh.transaction(() => {
        for (const table of TABLES) {
          const rows = data.tables[table]
          if (!Array.isArray(rows) || !rows.length) continue
          const cols = fresh.prepare(`PRAGMA table_info(${table})`).all().map(c => c.name)
          for (const row of rows) {
            const use = cols.filter(c => Object.prototype.hasOwnProperty.call(row, c))
            if (!use.length) continue
            fresh.prepare(`INSERT INTO ${table} (${use.join(',')}) VALUES (${use.map(() => '?').join(',')})`)
              .run(...use.map(c => row[c]))
          }
        }
      })
      insertAll()
      fresh.pragma('foreign_keys = ON')
      const integrity = fresh.pragma('integrity_check', { simple: true })
      if (integrity !== 'ok') throw new Error('فحص سلامة البيانات فشل: ' + integrity)
      const fkIssues = fresh.pragma('foreign_key_check')
      if (fkIssues && fkIssues.length) throw new Error('الملف يحتوي مراجع غير صحيحة بين الجداول')
      const products = fresh.prepare('SELECT COUNT(*) c FROM products').get().c
      if (products !== data.tables.products.length) throw new Error('عدد المنتجات المستوردة لا يطابق الملف')
    } catch (err) {
      fresh.close()
      for (const suffix of ['', '-wal', '-shm']) fs.rmSync(tmp + suffix, { force: true })
      throw err
    }
    fresh.close()
    state.db = reopen(tmp)
    return { ok: true, meta: meta() }
  }

  function csvEscape (v) {
    const s = v === null || v === undefined ? '' : String(v)
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s
  }

  function toCsv (headers, rows) {
    const lines = [headers.join(',')]
    for (const row of rows) lines.push(headers.map(h => csvEscape(row[h])).join(','))
    return '\uFEFF' + lines.join('\r\n') + '\r\n'
  }

  function exportCsv (payload) {
    const p = payload || {}
    if (!p.filePath) throw new Error('حدد مسار الحفظ')
    let headers, rows
    if (p.type === 'products') {
      headers = ['barcode', 'trade_name_ar', 'trade_name_en', 'scientific_name', 'category', 'unit', 'price', 'cost_price', 'reorder_level', 'stock']
      rows = state.db.prepare(`${PRODUCT_SELECT} ORDER BY p.trade_name_ar`).all().map(r => ({ ...r, category: r.category_ar }))
    } else if (p.type === 'sales') {
      headers = ['invoice_no', 'created_at', 'items', 'units', 'subtotal', 'discount', 'tax_amount', 'total', 'paid', 'change_amount', 'payment_method', 'status', 'refund_total']
      rows = state.db.prepare(`SELECT s.*, (SELECT COUNT(*) FROM sale_items i WHERE i.sale_id = s.id) AS items,
          (SELECT COALESCE(SUM(qty),0) FROM sale_items i WHERE i.sale_id = s.id) AS units
        FROM sales s WHERE s.created_at >= ? AND s.created_at <= ? ORDER BY s.id`).all(
        (p.from || '2000-01-01') + 'T00:00:00', (p.to || '2999-12-31') + 'T23:59:59')
    } else if (p.type === 'batches') {
      headers = ['trade_name_ar', 'barcode', 'batch_no', 'expiry_date', 'qty', 'cost_price', 'supplier_name']
      rows = listBatches({ filter: p.filter || 'all', limit: 100000 })
    } else {
      throw new Error('نوع التصدير غير معروف')
    }
    fs.writeFileSync(p.filePath, toCsv(headers, rows), 'utf8')
    return { ok: true, path: p.filePath, rows: rows.length }
  }

  function parseCsv (text) {
    const clean = text.replace(/^\uFEFF/, '')
    const rows = []
    let row = []
    let field = ''
    let quoted = false
    for (let i = 0; i < clean.length; i++) {
      const ch = clean[i]
      if (quoted) {
        if (ch === '"') {
          if (clean[i + 1] === '"') { field += '"'; i++ } else quoted = false
        } else field += ch
      } else if (ch === '"') quoted = true
      else if (ch === ',') { row.push(field); field = '' }
      else if (ch === '\n') { row.push(field); rows.push(row); row = []; field = '' }
      else if (ch === '\r') { /* skip */ }
      else field += ch
    }
    if (field.length || row.length) { row.push(field); rows.push(row) }
    return rows.filter(r => r.some(c => String(c).trim() !== ''))
  }

  function importProductsCsv (filePath) {
    if (!filePath) throw new Error('حدد الملف')
    const table = parseCsv(fs.readFileSync(filePath, 'utf8'))
    if (table.length < 2) throw new Error('الملف فارغ أو لا يحتوي صفوف بيانات')
    const headers = table[0].map(h => h.trim().toLowerCase())
    const idx = (name) => headers.indexOf(name)
    if (idx('trade_name_ar') < 0) throw new Error('الملف يجب أن يحتوي عمود trade_name_ar')
    if (idx('price') < 0) throw new Error('الملف يجب أن يحتوي عمود price')
    const db = state.db
    const catCache = new Map()
    const findCat = (name) => {
      if (!name) return null
      if (catCache.has(name)) return catCache.get(name)
      const found = db.prepare('SELECT id FROM categories WHERE name_ar = ? OR name_en = ?').get(name, name)
      const id = found ? found.id : db.prepare('INSERT INTO categories (name_ar, name_en, created_at) VALUES (?,?,?)').run(name, name, stamp()).lastInsertRowid
      catCache.set(name, id)
      return id
    }
    const result = { inserted: 0, updated: 0, skipped: 0, errors: [] }
    const run = db.transaction(() => {
      for (let i = 1; i < table.length; i++) {
        const cells = table[i]
        const get = (name) => { const j = idx(name); return j >= 0 ? String(cells[j] ?? '').trim() : '' }
        const name = get('trade_name_ar')
        const price = Number(get('price'))
        if (!name) { result.skipped++; result.errors.push(`سطر ${i + 1}: الاسم التجاري مطلوب`); continue }
        if (!Number.isFinite(price) || price < 0) { result.skipped++; result.errors.push(`سطر ${i + 1}: السعر غير صحيح`); continue }
        const barcode = get('barcode') || null
        const existing = barcode ? db.prepare('SELECT id FROM products WHERE barcode = ?').get(barcode) : null
        const categoryId = findCat(get('category'))
        const values = [name, get('trade_name_en') || null, get('scientific_name') || null, categoryId,
          get('unit') || 'علبة', price, Number(get('cost_price')) || 0, Number(get('reorder_level')) || 0]
        if (existing) {
          db.prepare(`UPDATE products SET trade_name_ar=?, trade_name_en=?, scientific_name=?, category_id=?,
            unit=?, price=?, cost_price=?, reorder_level=?, updated_at=? WHERE id=?`).run(...values, stamp(), existing.id)
          result.updated++
        } else {
          db.prepare(`INSERT INTO products (trade_name_ar, trade_name_en, scientific_name, category_id, unit, price,
            cost_price, reorder_level, barcode, is_active, created_at, updated_at)
            VALUES (?,?,?,?,?,?,?,?,?,1,?,?)`).run(...values, barcode, stamp(), stamp())
          result.inserted++
        }
      }
    })
    run()
    return result
  }

  const api = {
    state, getSettings, nextInvoice, listProducts, getProduct, saveProduct, deleteProduct,
    findByBarcode, searchPos, listCategories, saveCategory, addBatch, adjustStock, listBatches,
    createSale, getSale, listSales, returnSale,
    listPurchases, getPurchase, createPurchase, payPurchase,
    supplierBalances, saveSupplier, deleteSupplier, paySupplier, supplierLedger,
    dashboard, salesReport, topProducts, expiryLosses, writeOffExpired, saveSettings, meta, loadDemo,
    exportBackup, importBackup, exportCsv, importProductsCsv,
    todayStr, addDays, r2
  }

  const handle = (method, payload) => {
    const fn = api[method]
    if (typeof fn !== 'function') throw new Error('Unsupported action: ' + method)
    return fn(payload)
  }

  return { ...api, handle }
}

module.exports = { createApi, stamp, todayStr, addDays, r2, pad }
