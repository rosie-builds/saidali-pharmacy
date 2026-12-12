import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { Card, CardHead, Chip, Empty, Field, Icon, Modal, Tabs, api, shortDate, useUI } from '../ui.jsx'

const emptyProduct = { trade_name_ar: '', trade_name_en: '', scientific_name: '', barcode: '', category_id: '', unit: 'علبة', price: '', cost_price: '', reorder_level: 5, notes: '', is_active: 1 }

export default function Products () {
  const { L, money, toast, refreshBadges } = useUI()
  const [rows, setRows] = useState([])
  const [total, setTotal] = useState(0)
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState('all')
  const [categoryId, setCategoryId] = useState('')
  const [categories, setCategories] = useState([])
  const [form, setForm] = useState(null)
  const [detail, setDetail] = useState(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      const res = await api.call('listProducts', { q, filter, categoryId: categoryId || null, limit: 300 })
      setRows(res.rows)
      setTotal(res.total)
    } catch (err) { toast(err.message, 'error') }
  }, [q, filter, categoryId, toast])

  useEffect(() => { const id = setTimeout(load, 120); return () => clearTimeout(id) }, [load])
  useEffect(() => { api.call('listCategories').then(setCategories).catch(() => {}) }, [])

  const openDetail = async (id) => {
    try { setDetail(await api.call('getProduct', id)) } catch (err) { toast(err.message, 'error') }
  }

  useEffect(() => {
    window.__shotProducts = {
      openFirst: () => { if (rows[0]) openDetail(rows[0].id) },
      openByBarcode: async (code) => {
        const res = await api.call('listProducts', { q: code, limit: 1 })
        if (res.rows[0]) openDetail(res.rows[0].id)
      }
    }
  }, [rows])

  const save = async () => {
    setBusy(true)
    try {
      await api.call('saveProduct', form)
      toast(L('تم حفظ الصنف', 'Product saved'))
      setForm(null)
      load()
      refreshBadges()
    } catch (err) { toast(err.message, 'error') } finally { setBusy(false) }
  }

  const remove = async (row) => {
    if (!window.confirm(L(`حذف ${row.trade_name_ar}؟`, `Delete ${row.trade_name_en || row.trade_name_ar}?`))) return
    try {
      const res = await api.call('deleteProduct', row.id)
      toast(res.archived ? L('الصنف له مبيعات — تم أرشفته', 'Product has sales — archived instead') : L('تم الحذف', 'Deleted'))
      load()
    } catch (err) { toast(err.message, 'error') }
  }

  const exportCsv = async () => {
    const filePath = await window.saidali.saveDialog({
      title: L('تصدير الأصناف', 'Export products'),
      defaultPath: 'products.csv',
      filters: [{ name: 'CSV', extensions: ['csv'] }]
    })
    if (!filePath) return
    try {
      const res = await api.call('exportCsv', { type: 'products', filePath })
      toast(L(`تم تصدير ${res.rows} صنفًا`, `Exported ${res.rows} products`))
    } catch (err) { toast(err.message, 'error') }
  }

  const filters = [
    { value: 'all', label: L('الكل', 'All') },
    { value: 'low', label: L('ناقص', 'Low stock') },
    { value: 'expiring', label: L('قرب الانتهاء', 'Near expiry') },
    { value: 'expired', label: L('منتهي', 'Expired') },
    { value: 'inactive', label: L('مؤرشف', 'Archived') }
  ]

  return (
    <>
      <Card>
        <div className="card-pad" style={{ paddingBottom: 14 }}>
          <div className="toolbar">
            <div className="input-group grow">
              <Icon name="search" size={17} />
              <input className="input" placeholder={L('ابحث بالاسم، المادة الفعالة، أو الباركود…', 'Search name, substance or barcode…')} value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <select className="select" style={{ width: 190 }} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              <option value="">{L('كل التصنيفات', 'All categories')}</option>
              {categories.map(c => <option key={c.id} value={c.id}>{L(c.name_ar, c.name_en)}</option>)}
            </select>
            <Tabs value={filter} onChange={setFilter} items={filters} />
            <button className="btn btn-ghost" onClick={exportCsv}><Icon name="download" size={16} />{L('تصدير CSV', 'Export CSV')}</button>
            <button className="btn btn-primary" onClick={() => setForm({ ...emptyProduct })}><Icon name="plus" size={16} />{L('صنف جديد', 'New product')}</button>
          </div>
        </div>
        <div className="table-wrap" style={{ maxHeight: 'calc(100vh - 300px)' }}>
          <table className="table">
            <thead>
              <tr>
                <th>{L('الصنف', 'Product')}</th>
                <th>{L('الباركود', 'Barcode')}</th>
                <th>{L('التصنيف', 'Category')}</th>
                <th className="right">{L('سعر البيع', 'Price')}</th>
                <th className="center">{L('المخزون', 'Stock')}</th>
                <th>{L('أقرب صلاحية', 'Nearest expiry')}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map(p => {
                const stockTone = p.stock <= 0 ? 'danger' : p.stock <= p.reorder_level ? 'warn' : 'ok'
                return (
                  <tr key={p.id} className="row-click" onClick={() => openDetail(p.id)}>
                    <td>
                      <div className="strong">{p.trade_name_ar}</div>
                      <div className="muted tiny">{p.scientific_name || p.trade_name_en || '—'}</div>
                    </td>
                    <td className="num muted">{p.barcode || '—'}</td>
                    <td className="muted">{L(p.category_ar, p.category_en) || '—'}</td>
                    <td className="num right strong">{money(p.price)}</td>
                    <td className="center"><Chip tone={stockTone}>{p.stock}</Chip></td>
                    <td className="num">{p.nearest_expiry ? shortDate(p.nearest_expiry) : '—'}</td>
                    <td>
                      <div className="actions">
                        <button className="btn btn-ghost btn-sm" onClick={(e) => { e.stopPropagation(); setForm({ ...p, category_id: p.category_id || '' }) }}>
                          <Icon name="edit" size={14} />
                        </button>
                        <button className="btn btn-ghost btn-sm" onClick={(e) => { e.stopPropagation(); remove(p) }}>
                          <Icon name="trash" size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
              {rows.length === 0 ? (
                <tr><td colSpan={7}><Empty icon="pill" title={L('لا توجد أصناف مطابقة', 'No matching products')} text={L('أضف صنفًا جديدًا أو غيّر البحث', 'Add a product or change the filter')} /></td></tr>
              ) : null}
            </tbody>
          </table>
        </div>
        <div className="card-pad" style={{ paddingTop: 10, paddingBottom: 12 }}>
          <span className="small muted">{L('إجمالي', 'Total')} {total} {L('صنف', 'products')} · {L('اضغط على أي صف لعرض الدفعات', 'click a row to see batches')}</span>
        </div>
      </Card>

      {form ? <ProductForm form={form} setForm={setForm} categories={categories} onSave={save} busy={busy} onClose={() => setForm(null)} /> : null}
      {detail ? <ProductDetail data={detail} onClose={() => setDetail(null)} onChanged={() => { load(); openDetail(detail.product.id) }} /> : null}
    </>
  )
}

function ProductForm ({ form, setForm, categories, onSave, busy, onClose }) {
  const { L } = useUI()
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })
  return (
    <Modal
      title={form.id ? L('تعديل صنف', 'Edit product') : L('صنف جديد', 'New product')}
      onClose={onClose}
      width="wide"
      footer={(
        <>
          <button className="btn btn-ghost" onClick={onClose}>{L('إلغاء', 'Cancel')}</button>
          <button className="btn btn-primary" disabled={busy} onClick={onSave}><Icon name="save" size={16} />{L('حفظ', 'Save')}</button>
        </>
      )}
    >
      <div className="form-grid">
        <Field label={L('الاسم التجاري (عربي)', 'Trade name (Arabic)')}>
          <input className="input" value={form.trade_name_ar} onChange={set('trade_name_ar')} autoFocus />
        </Field>
        <Field label={L('الاسم التجاري (إنجليزي)', 'Trade name (English)')}>
          <input className="input" value={form.trade_name_en || ''} onChange={set('trade_name_en')} />
        </Field>
        <Field label={L('المادة الفعالة', 'Scientific name')}>
          <input className="input" value={form.scientific_name || ''} onChange={set('scientific_name')} />
        </Field>
        <Field label={L('الباركود', 'Barcode')}>
          <input className="input num" value={form.barcode || ''} onChange={set('barcode')} />
        </Field>
        <Field label={L('التصنيف', 'Category')}>
          <select className="select" value={form.category_id || ''} onChange={set('category_id')}>
            <option value="">{L('بدون تصنيف', 'Uncategorized')}</option>
            {categories.map(c => <option key={c.id} value={c.id}>{L(c.name_ar, c.name_en)}</option>)}
          </select>
        </Field>
        <Field label={L('الوحدة', 'Unit')}>
          <input className="input" value={form.unit} onChange={set('unit')} />
        </Field>
        <Field label={L('سعر البيع', 'Sale price')}>
          <input className="input num" inputMode="decimal" value={form.price} onChange={set('price')} />
        </Field>
        <Field label={L('سعر التكلفة', 'Cost price')}>
          <input className="input num" inputMode="decimal" value={form.cost_price || ''} onChange={set('cost_price')} />
        </Field>
        <Field label={L('حد إعادة الطلب', 'Reorder level')}>
          <input className="input num" inputMode="numeric" value={form.reorder_level} onChange={set('reorder_level')} />
        </Field>
        <Field label={L('ملاحظات', 'Notes')} className="span-2">
          <textarea className="textarea" value={form.notes || ''} onChange={set('notes')} />
        </Field>
      </div>
    </Modal>
  )
}

function ProductDetail ({ data, onClose, onChanged }) {
  const { L, money, toast } = useUI()
  const { product, batches, movements } = data
  const [batch, setBatch] = useState({ batch_no: '', expiry_date: '', qty: '', cost_price: product.cost_price || '' })
  const [adjust, setAdjust] = useState(null)
  const [tab, setTab] = useState('batches')

  const addBatch = async () => {
    try {
      await api.call('addBatch', { product_id: product.id, ...batch })
      toast(L('تمت إضافة الدفعة', 'Batch added'))
      setBatch({ batch_no: '', expiry_date: '', qty: '', cost_price: product.cost_price || '' })
      onChanged()
    } catch (err) { toast(err.message, 'error') }
  }

  return (
    <Modal title={product.trade_name_ar} onClose={onClose} width="wide"
      footer={<button className="btn btn-ghost" onClick={onClose}>{L('إغلاق', 'Close')}</button>}>
      <div className="row" style={{ gap: 18, flexWrap: 'wrap' }}>
        <div className="grow">
          <div className="small muted">{product.scientific_name || product.trade_name_en}</div>
          <div className="row" style={{ marginTop: 8, gap: 8 }}>
            <Chip tone="info">{L('باركود', 'barcode')} {product.barcode || '—'}</Chip>
            <Chip>{product.unit}</Chip>
            <Chip tone={product.stock > 0 ? 'ok' : 'danger'}>{product.stock} {L('في المخزون', 'in stock')}</Chip>
          </div>
        </div>
        <div className="right">
          <div className="tiny muted">{L('سعر البيع', 'Price')}</div>
          <div style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 700 }}>{money(product.price)}</div>
        </div>
      </div>

      <Tabs value={tab} onChange={setTab} items={[
        { value: 'batches', label: L('الدفعات', 'Batches') },
        { value: 'add', label: L('إضافة دفعة', 'Add batch') },
        { value: 'moves', label: L('حركة المخزون', 'Movements') }
      ]} />

      {tab === 'batches' ? (
        <div className="table-wrap" style={{ border: '1px solid var(--line)', borderRadius: 12 }}>
          <table className="table">
            <thead><tr>
              <th>{L('الدفعة', 'Batch')}</th><th>{L('الصلاحية', 'Expiry')}</th>
              <th className="center">{L('الكمية', 'Qty')}</th><th className="right">{L('التكلفة', 'Cost')}</th>
              <th>{L('المورد', 'Supplier')}</th><th />
            </tr></thead>
            <tbody>
              {batches.map(b => {
                const expired = b.expiry_date && b.expiry_date < new Date().toISOString().slice(0, 10)
                return (
                  <tr key={b.id}>
                    <td className="strong">{b.batch_no || '—'}</td>
                    <td className="num">{shortDate(b.expiry_date)} {expired ? <Chip tone="danger">{L('منتهي', 'expired')}</Chip> : null}</td>
                    <td className="center"><Chip tone={b.qty > 0 ? 'ok' : ''}>{b.qty}</Chip></td>
                    <td className="num right">{money(b.cost_price)}</td>
                    <td className="muted small">{b.supplier_name || '—'}</td>
                    <td><button className="btn btn-ghost btn-sm" onClick={() => setAdjust({ batch: b, qty_change: '', reason: 'stocktake', note: '' })}>{L('تعديل', 'Adjust')}</button></td>
                  </tr>
                )
              })}
              {batches.length === 0 ? <tr><td colSpan={6}><Empty title={L('لا دفعات', 'No batches')} text={L('أضف دفعة لتظهر في المخزون', 'Add a batch to put it in stock')} /></td></tr> : null}
            </tbody>
          </table>
        </div>
      ) : null}

      {tab === 'add' ? (
        <div className="stack">
          <div className="form-grid">
            <Field label={L('رقم الدفعة', 'Batch number')}><input className="input" value={batch.batch_no} onChange={(e) => setBatch({ ...batch, batch_no: e.target.value })} /></Field>
            <Field label={L('تاريخ الانتهاء', 'Expiry date')}><input className="input" type="date" value={batch.expiry_date} onChange={(e) => setBatch({ ...batch, expiry_date: e.target.value })} /></Field>
            <Field label={L('الكمية', 'Quantity')}><input className="input num" inputMode="numeric" value={batch.qty} onChange={(e) => setBatch({ ...batch, qty: e.target.value })} /></Field>
            <Field label={L('سعر التكلفة', 'Cost price')}><input className="input num" inputMode="decimal" value={batch.cost_price} onChange={(e) => setBatch({ ...batch, cost_price: e.target.value })} /></Field>
          </div>
          <button className="btn btn-primary" onClick={addBatch}><Icon name="plus" size={16} />{L('إضافة للمخزون', 'Add to stock')}</button>
        </div>
      ) : null}

      {tab === 'moves' ? (
        <div className="table-wrap" style={{ border: '1px solid var(--line)', borderRadius: 12, maxHeight: 320 }}>
          <table className="table">
            <thead><tr><th>{L('التاريخ', 'Date')}</th><th>{L('الحركة', 'Change')}</th><th>{L('السبب', 'Reason')}</th><th>{L('ملاحظة', 'Note')}</th></tr></thead>
            <tbody>
              {movements.map(m => (
                <tr key={m.id}>
                  <td className="num small">{shortDate(m.created_at)}</td>
                  <td className={`num strong ${m.qty_change > 0 ? '' : 'muted'}`}>{m.qty_change > 0 ? '+' : ''}{m.qty_change}</td>
                  <td className="small">{m.reason}</td>
                  <td className="small muted">{m.note || m.batch_no || '—'}</td>
                </tr>
              ))}
              {movements.length === 0 ? <tr><td colSpan={4}><Empty title={L('لا حركة بعد', 'No movements')} /></td></tr> : null}
            </tbody>
          </table>
        </div>
      ) : null}

      {adjust ? <AdjustModal adjust={adjust} setAdjust={setAdjust} onDone={() => { setAdjust(null); onChanged() }} /> : null}
    </Modal>
  )
}

export function AdjustModal ({ adjust, setAdjust, onDone }) {
  const { L, toast } = useUI()
  const reasons = [
    { value: 'stocktake', ar: 'جرد وتصحيح', en: 'Stocktake' },
    { value: 'damaged', ar: 'تالف', en: 'Damaged' },
    { value: 'expiry', ar: 'إعدام منتهي الصلاحية', en: 'Expired write-off' },
    { value: 'supplier_return', ar: 'مرتجع للمورد', en: 'Return to supplier' },
    { value: 'other', ar: 'سبب آخر', en: 'Other' }
  ]
  const submit = async () => {
    try {
      await api.call('adjustStock', { batch_id: adjust.batch.id, qty_change: Number(adjust.qty_change), reason: adjust.reason, note: adjust.note })
      toast(L('تم تعديل المخزون', 'Stock adjusted'))
      onDone()
    } catch (err) { toast(err.message, 'error') }
  }
  return (
    <Modal title={L('تعديل مخزون الدفعة', 'Adjust batch stock')} onClose={() => setAdjust(null)} width="narrow"
      footer={<><button className="btn btn-ghost" onClick={() => setAdjust(null)}>{L('إلغاء', 'Cancel')}</button>
        <button className="btn btn-primary" onClick={submit}>{L('تطبيق', 'Apply')}</button></>}>
      <div className="small muted">{adjust.batch.batch_no} · {L('المتاح حاليًا', 'current')} {adjust.batch.qty}</div>
      <Field label={L('التغيير (بالسالب للنقص)', 'Change (negative to reduce)')}>
        <input className="input num" value={adjust.qty_change} onChange={(e) => setAdjust({ ...adjust, qty_change: e.target.value })} placeholder="-5" autoFocus />
      </Field>
      <Field label={L('السبب', 'Reason')}>
        <select className="select" value={adjust.reason} onChange={(e) => setAdjust({ ...adjust, reason: e.target.value })}>
          {reasons.map(r => <option key={r.value} value={r.value}>{L(r.ar, r.en)}</option>)}
        </select>
      </Field>
      <Field label={L('ملاحظة', 'Note')}>
        <input className="input" value={adjust.note} onChange={(e) => setAdjust({ ...adjust, note: e.target.value })} />
      </Field>
    </Modal>
  )
}
