'use strict'
const path = require('node:path')
const fs = require('node:fs')
const Database = require('better-sqlite3')

/**
 * Migrations are applied in order and tracked with PRAGMA user_version.
 * Never edit an applied migration: append a new one.
 */
const MIGRATIONS = [
  // 1 — initial schema
  (db) => {
    db.exec(`
      CREATE TABLE settings (
        key   TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );

      CREATE TABLE categories (
        id         INTEGER PRIMARY KEY,
        name_ar    TEXT NOT NULL,
        name_en    TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE suppliers (
        id              INTEGER PRIMARY KEY,
        name            TEXT NOT NULL,
        phone           TEXT,
        address         TEXT,
        notes           TEXT,
        opening_balance REAL NOT NULL DEFAULT 0,
        created_at      TEXT NOT NULL
      );

      CREATE TABLE products (
        id              INTEGER PRIMARY KEY,
        barcode         TEXT,
        trade_name_ar   TEXT NOT NULL,
        trade_name_en   TEXT,
        scientific_name TEXT,
        category_id     INTEGER REFERENCES categories(id) ON DELETE SET NULL,
        unit            TEXT NOT NULL DEFAULT 'علبة',
        price           REAL NOT NULL DEFAULT 0,
        cost_price      REAL NOT NULL DEFAULT 0,
        reorder_level   INTEGER NOT NULL DEFAULT 5,
        notes           TEXT,
        is_active       INTEGER NOT NULL DEFAULT 1,
        created_at      TEXT NOT NULL,
        updated_at      TEXT NOT NULL
      );
      CREATE UNIQUE INDEX ux_products_barcode ON products(barcode)
        WHERE barcode IS NOT NULL AND barcode <> '';
      CREATE INDEX ix_products_name_ar ON products(trade_name_ar);
      CREATE INDEX ix_products_name_en ON products(trade_name_en);
      CREATE INDEX ix_products_category ON products(category_id);

      CREATE TABLE batches (
        id          INTEGER PRIMARY KEY,
        product_id  INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
        batch_no    TEXT,
        expiry_date TEXT,
        qty         INTEGER NOT NULL DEFAULT 0,
        cost_price  REAL NOT NULL DEFAULT 0,
        supplier_id INTEGER REFERENCES suppliers(id) ON DELETE SET NULL,
        received_at TEXT NOT NULL,
        created_at  TEXT NOT NULL
      );
      CREATE INDEX ix_batches_product ON batches(product_id, expiry_date);
      CREATE INDEX ix_batches_expiry ON batches(expiry_date, qty);

      CREATE TABLE sales (
        id             INTEGER PRIMARY KEY,
        invoice_no     TEXT NOT NULL UNIQUE,
        created_at     TEXT NOT NULL,
        subtotal       REAL NOT NULL DEFAULT 0,
        discount       REAL NOT NULL DEFAULT 0,
        tax_rate       REAL NOT NULL DEFAULT 0,
        tax_amount     REAL NOT NULL DEFAULT 0,
        total          REAL NOT NULL DEFAULT 0,
        paid           REAL NOT NULL DEFAULT 0,
        change_amount  REAL NOT NULL DEFAULT 0,
        payment_method TEXT NOT NULL DEFAULT 'cash',
        customer_name  TEXT,
        note           TEXT,
        status         TEXT NOT NULL DEFAULT 'completed',
        refund_total   REAL NOT NULL DEFAULT 0
      );
      CREATE INDEX ix_sales_created ON sales(created_at);

      CREATE TABLE sale_items (
        id           INTEGER PRIMARY KEY,
        sale_id      INTEGER NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
        product_id   INTEGER REFERENCES products(id) ON DELETE SET NULL,
        product_name TEXT NOT NULL,
        barcode      TEXT,
        unit         TEXT,
        qty          INTEGER NOT NULL,
        unit_price   REAL NOT NULL,
        unit_cost    REAL NOT NULL DEFAULT 0,
        discount     REAL NOT NULL DEFAULT 0,
        line_total   REAL NOT NULL,
        returned_qty INTEGER NOT NULL DEFAULT 0
      );
      CREATE INDEX ix_sale_items_sale ON sale_items(sale_id);
      CREATE INDEX ix_sale_items_product ON sale_items(product_id);

      CREATE TABLE sale_batch_alloc (
        id           INTEGER PRIMARY KEY,
        sale_item_id INTEGER NOT NULL REFERENCES sale_items(id) ON DELETE CASCADE,
        batch_id     INTEGER REFERENCES batches(id) ON DELETE SET NULL,
        qty          INTEGER NOT NULL,
        unit_cost    REAL NOT NULL DEFAULT 0
      );
      CREATE INDEX ix_sale_alloc_item ON sale_batch_alloc(sale_item_id);

      CREATE TABLE purchases (
        id          INTEGER PRIMARY KEY,
        invoice_no  TEXT NOT NULL UNIQUE,
        supplier_id INTEGER NOT NULL REFERENCES suppliers(id),
        created_at  TEXT NOT NULL,
        subtotal    REAL NOT NULL DEFAULT 0,
        discount    REAL NOT NULL DEFAULT 0,
        total       REAL NOT NULL DEFAULT 0,
        paid        REAL NOT NULL DEFAULT 0,
        note        TEXT,
        status      TEXT NOT NULL DEFAULT 'received'
      );
      CREATE INDEX ix_purchases_supplier ON purchases(supplier_id);
      CREATE INDEX ix_purchases_created ON purchases(created_at);

      CREATE TABLE purchase_items (
        id          INTEGER PRIMARY KEY,
        purchase_id INTEGER NOT NULL REFERENCES purchases(id) ON DELETE CASCADE,
        product_id  INTEGER NOT NULL,
        batch_id    INTEGER,
        qty         INTEGER NOT NULL,
        unit_cost   REAL NOT NULL,
        line_total  REAL NOT NULL,
        expiry_date TEXT
      );
      CREATE INDEX ix_purchase_items_purchase ON purchase_items(purchase_id);

      CREATE TABLE stock_movements (
        id         INTEGER PRIMARY KEY,
        product_id INTEGER NOT NULL,
        batch_id   INTEGER,
        qty_change INTEGER NOT NULL,
        reason     TEXT NOT NULL,
        ref_type   TEXT,
        ref_id     INTEGER,
        note       TEXT,
        created_at TEXT NOT NULL
      );
      CREATE INDEX ix_moves_product ON stock_movements(product_id, created_at);

      CREATE TABLE returns (
        id         INTEGER PRIMARY KEY,
        sale_id    INTEGER NOT NULL REFERENCES sales(id),
        created_at TEXT NOT NULL,
        total      REAL NOT NULL DEFAULT 0,
        reason     TEXT,
        restock    INTEGER NOT NULL DEFAULT 1
      );
      CREATE INDEX ix_returns_sale ON returns(sale_id);

      CREATE TABLE return_items (
        id           INTEGER PRIMARY KEY,
        return_id    INTEGER NOT NULL REFERENCES returns(id) ON DELETE CASCADE,
        sale_item_id INTEGER NOT NULL,
        product_id   INTEGER,
        qty          INTEGER NOT NULL,
        unit_price   REAL NOT NULL,
        total        REAL NOT NULL
      );

      CREATE TABLE supplier_payments (
        id          INTEGER PRIMARY KEY,
        supplier_id INTEGER NOT NULL REFERENCES suppliers(id),
        created_at  TEXT NOT NULL,
        amount      REAL NOT NULL,
        method      TEXT,
        note        TEXT
      );
      CREATE INDEX ix_supplier_payments ON supplier_payments(supplier_id);
    `)
  }
]

function openDatabase (file) {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const db = new Database(file)
  db.pragma('journal_mode = WAL')
  db.pragma('synchronous = NORMAL')
  db.pragma('foreign_keys = ON')
  db.pragma('busy_timeout = 5000')
  db.pragma('temp_store = MEMORY')
  db.pragma('cache_size = -20000')
  migrate(db)
  return db
}

function migrate (db) {
  const current = db.pragma('user_version', { simple: true })
  for (let v = current; v < MIGRATIONS.length; v++) {
    const run = db.transaction(() => {
      MIGRATIONS[v](db)
      db.pragma(`user_version = ${v + 1}`)
    })
    run()
  }
}

module.exports = { openDatabase, MIGRATIONS }
