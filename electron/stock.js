'use strict'

/**
 * First-expiry-first-out allocation: a sale consumes the batch that expires
 * soonest (expired batches are skipped), then the next one, and so on.
 * Returns the allocations actually made. Caller owns the transaction.
 */
function allocateFefo (db, productId, qty, today) {
  const rows = db.prepare(`
    SELECT id, qty, cost_price, expiry_date
    FROM batches
    WHERE product_id = ? AND qty > 0 AND (expiry_date IS NULL OR expiry_date >= ?)
    ORDER BY (expiry_date IS NULL), expiry_date ASC, id ASC
  `).all(productId, today)
  const allocations = []
  let left = qty
  for (const b of rows) {
    if (left <= 0) break
    const take = Math.min(left, b.qty)
    allocations.push({ batch_id: b.id, qty: take, unit_cost: b.cost_price })
    left -= take
  }
  return { allocations, missing: left }
}

function applyAllocations (db, productId, allocations, reason, refType, refId, createdAt) {
  const upd = db.prepare('UPDATE batches SET qty = qty - ? WHERE id = ?')
  const mov = db.prepare(`INSERT INTO stock_movements
    (product_id, batch_id, qty_change, reason, ref_type, ref_id, note, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
  for (const a of allocations) {
    upd.run(a.qty, a.batch_id)
    mov.run(productId, a.batch_id, -a.qty, reason, refType, refId, null, createdAt)
  }
}

function productStock (db, productId) {
  return db.prepare('SELECT COALESCE(SUM(qty),0) AS q FROM batches WHERE product_id = ?').get(productId).q
}

module.exports = { allocateFefo, applyAllocations, productStock }
