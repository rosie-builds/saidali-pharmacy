import React, { useCallback, useEffect, useState } from 'react'
import { Card, Chip, Empty, Field, Icon, Modal, api, shortDate, useUI } from '../ui.jsx'

export default function Purchases () {
  const { L, money, toast } = useUI()
  const [rows, setRows] = useState([])
  const [q, setQ] = useState('')
  const [creating, setCreating] = useState(false)
  const [view, setView] = useState(null)

  const load = useCallback(async () => {
    try {
      const res = await api.call('listPurchases', { q, limit: 200 })
      setRows(res.rows)
    } catch (err) { toast(err.message, 'error') }
  }, [q, toast])

  useEffect(() => { const id = setTimeout(load, 120); return () => clearTimeout(id) }, [load])

  const openInvoice = async (id) => {
    try { setView(await api.call('getPurchase', id)) } catch (err) { toast(err.message, 'error') }
  }

  return (
    <>
      <Card>
        <div className="card-pad" style={{ paddingBottom: 14 }}>
          <div className="toolbar">
            <div className="input-group grow">
              <Icon name="search" size={17} />
              <input className="input" placeholder={L('رقم الفاتورة أو اسم المورد…', 'Invoice number or supplier…')} value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <button className="btn btn-primary" onClick={() => setCreating(true)}>
              <Icon name="plus" size={16} />{L('فاتورة شراء جديدة', 'New purchase invoice')}
            </button>
          </div>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead><tr>
              <th>{L('الفاتورة', 'Invoice')}</th>
              <th>{L('المورد', 'Supplier')}</th>
              <th>{L('التاريخ', 'Date')}</th>
              <th className="center">{L('الوحدات', 'Units')}</th>
              <th className="right">{L('الإجمالي', 'Total')}</th>
              <th className="right">{L('المدفوع', 'Paid')}</th>
              <th className="right">{L('المتبقي', 'Due')}</th>
              <th />
            </tr></thead>
            <tbody>
              {rows.map(p => {
                const due = Math.max(0, p.total - p.paid)
                return (
                  <tr key={p.id} className="row-click" onClick={() => openInvoice(p.id)}>
                    <td className="strong num">{p.invoice_no}</td>
                    <td>{p.supplier_name}</td>
                    <td className="num muted">{shortDate(p.created_at)}</td>
                    <td className="center num">{p.units}</td>
                    <td className="num right strong">{money(p.total)}</td>
                    <td className="num right">{money(p.paid)}</td>
                    <td className="num right">{due > 0 ? <Chip tone="warn">{money(due)}</Chip> : <Chip tone="ok">{L('مسدد', 'paid')}</Chip>}</td>
                    <td><button className="btn btn-ghost btn-sm" onClick={(e) => { e.stopPropagation(); openInvoice(p.id) }}><Icon name="arrow" size={14} /></button></td>
                  </tr>
                )
              })}
              {rows.length === 0 ? <tr><td colSpan={8}><Empty icon="truck" title={L('لا فواتير شراء', 'No purchase invoices')} text={L('سجّل أول فاتورة لتزيد المخزون', 'Record one to raise stock')} /></td></tr> : null}
            </tbody>
          </table>
        </div>
      </Card>

      {creating ? <NewPurchase onClose={() => setCreating(false)} onSaved={() => { setCreating(false); load() }} /> : null}
      {view ? <PurchaseView data={view} onClose={() => setView(null)} onPaid={() => { load(); openInvoice(view.purchase.id) }} /> : null}
    </>
  )
}

function NewPurchase ({ onClose, onSaved }) {
  const { L, money, toast } = useUI()
  const [suppliers, setSuppliers] = useState([])
  const [supplierId, setSupplierId] = useState('')
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [lines, setLines] = useState([])
  const [discount, setDiscount] = useState('')
  const [paid, setPaid] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    api.call('supplierBalances').then(setSuppliers).catch(() => {})
  }, [])

  useEffect(() => {
    const id = setTimeout(async () => {
      if (!query.trim()) { setResults([]); return }
      try { setResults(await api.call('searchPos', { q: query, limit: 8 })) } catch (e) { /* ignore */ }
    }, 150)
    return () => clearTimeout(id)
  }, [query])

  const addLine = (p) => {
    if (lines.some(l => l.product_id === p.id)) { setQuery(''); setResults([]); return }
    setLines([...lines, { product_id: p.id, name: p.trade_name_ar, qty: 10, unit_cost: p.cost_price || p.price, expiry_date: '', batch_no: '' }])
    setQuery('')
    setResults([])
  }

  const setLine = (idx, key, value) => setLines(lines.map((l, i) => i === idx ? { ...l, [key]: value } : l))
  const removeLine = (idx) => setLines(lines.filter((_, i) => i !== idx))

  const subtotal = lines.reduce((a, l) => a + (Number(l.qty) || 0) * (Number(l.unit_cost) || 0), 0)
  const total = Math.max(0, subtotal - (Number(discount) || 0))

  const save = async () => {
    if (!supplierId) { toast(L('اختر المورد', 'Choose a supplier'), 'error'); return }
    if (!lines.length) { toast(L('أضف صنفًا واحدًا على الأقل', 'Add at least one item'), 'error'); return }
    setBusy(true)
    try {
      const res = await api.call('createPurchase', {
        supplier_id: Number(supplierId),
        items: lines.map(l => ({ product_id: l.product_id, qty: Number(l.qty), unit_cost: Number(l.unit_cost), expiry_date: l.expiry_date || null, batch_no: l.batch_no || null })),
        discount: Number(discount) || 0,
        paid: Number(paid) || 0,
        note
      })
      toast(L(`تم حفظ فاتورة الشراء ${res.purchase.invoice_no}`, `Purchase ${res.purchase.invoice_no} saved`))
      onSaved()
    } catch (err) { toast(err.message, 'error') } finally { setBusy(false) }
  }

  return (
    <Modal title={L('فاتورة شراء جديدة', 'New purchase invoice')} onClose={onClose} width="wide"
      footer={<>
        <button className="btn btn-ghost" onClick={onClose}>{L('إلغاء', 'Cancel')}</button>
        <button className="btn btn-primary" disabled={busy} onClick={save}><Icon name="save" size={16} />{L('حفظ الفاتورة', 'Save invoice')}</button>
      </>}>
      <div className="form-grid">
        <Field label={L('المورد', 'Supplier')}>
          <select className="select" value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
            <option value="">{L('اختر المورد', 'Select supplier')}</option>
            {suppliers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </Field>
        <Field label={L('ملاحظة', 'Note')}>
          <input className="input" value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </div>

      <Field label={L('إضافة صنف للفاتورة', 'Add product')}>
        <div className="input-group">
          <Icon name="search" size={17} />
          <input className="input" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={L('ابحث بالاسم أو الباركود…', 'Search by name or barcode…')} />
        </div>
      </Field>
      {results.length ? (
        <div style={{ border: '1px solid var(--line)', borderRadius: 12, overflow: 'hidden' }}>
          {results.map(p => (
            <button key={p.id} className="list-row" style={{ width: '100%', border: 0, background: '#fff', padding: '9px 12px', textAlign: 'start' }} onClick={() => addLine(p)}>
              <div className="grow">
                <div style={{ fontSize: 13.5, fontWeight: 600 }}>{p.trade_name_ar}</div>
                <div className="tiny muted">{p.barcode} · {L('تكلفة', 'cost')} {money(p.cost_price)}</div>
              </div>
              <Icon name="plus" size={16} />
            </button>
          ))}
        </div>
      ) : null}

      <div className="table-wrap" style={{ border: '1px solid var(--line)', borderRadius: 12 }}>
        <table className="table">
          <thead><tr>
            <th>{L('الصنف', 'Product')}</th><th style={{ width: 90 }}>{L('الكمية', 'Qty')}</th>
            <th style={{ width: 110 }}>{L('التكلفة', 'Cost')}</th><th style={{ width: 150 }}>{L('الانتهاء', 'Expiry')}</th>
            <th style={{ width: 120 }}>{L('رقم الدفعة', 'Batch')}</th><th />
          </tr></thead>
          <tbody>
            {lines.map((l, i) => (
              <tr key={l.product_id}>
                <td className="strong">{l.name}</td>
                <td><input className="input" style={{ height: 32 }} inputMode="numeric" value={l.qty} onChange={(e) => setLine(i, 'qty', e.target.value)} /></td>
                <td><input className="input" style={{ height: 32 }} inputMode="decimal" value={l.unit_cost} onChange={(e) => setLine(i, 'unit_cost', e.target.value)} /></td>
                <td><input className="input" style={{ height: 32 }} type="date" value={l.expiry_date} onChange={(e) => setLine(i, 'expiry_date', e.target.value)} /></td>
                <td><input className="input" style={{ height: 32 }} value={l.batch_no} onChange={(e) => setLine(i, 'batch_no', e.target.value)} /></td>
                <td><button className="btn btn-ghost btn-sm" onClick={() => removeLine(i)}><Icon name="trash" size={14} /></button></td>
              </tr>
            ))}
            {lines.length === 0 ? <tr><td colSpan={6}><Empty title={L('لم تضف أصنافًا', 'No items yet')} text={L('ابحث عن صنف وأضفه', 'Search a product and add it')} /></td></tr> : null}
          </tbody>
        </table>
      </div>

      <div className="form-grid">
        <Field label={L('خصم على الفاتورة', 'Invoice discount')}>
          <input className="input num" inputMode="decimal" value={discount} onChange={(e) => setDiscount(e.target.value.replace(/[^\d.]/g, ''))} />
        </Field>
        <Field label={L('المدفوع للمورد', 'Amount paid')}>
          <input className="input num" inputMode="decimal" value={paid} onChange={(e) => setPaid(e.target.value.replace(/[^\d.]/g, ''))} />
        </Field>
      </div>
      <div className="between" style={{ background: 'var(--brand-soft)', padding: '12px 16px', borderRadius: 12 }}>
        <span>{L('إجمالي الفاتورة', 'Invoice total')}</span>
        <b style={{ fontFamily: 'var(--font-display)', fontSize: 20 }}>{money(total)}</b>
      </div>
    </Modal>
  )
}

function PurchaseView ({ data, onClose, onPaid }) {
  const { L, money, toast } = useUI()
  const { purchase, items } = data
  const [amount, setAmount] = useState('')
  const due = Math.max(0, purchase.total - purchase.paid)

  const pay = async () => {
    try {
      await api.call('payPurchase', { purchase_id: purchase.id, amount: Number(amount) })
      toast(L('تم تسجيل الدفعة', 'Payment recorded'))
      onPaid()
    } catch (err) { toast(err.message, 'error') }
  }

  return (
    <Modal title={`${L('فاتورة شراء', 'Purchase')} ${purchase.invoice_no}`} onClose={onClose} width="wide"
      footer={<button className="btn btn-ghost" onClick={onClose}>{L('إغلاق', 'Close')}</button>}>
      <div className="row" style={{ gap: 24, flexWrap: 'wrap' }}>
        <div><div className="tiny muted">{L('المورد', 'Supplier')}</div><b>{purchase.supplier_name}</b></div>
        <div><div className="tiny muted">{L('التاريخ', 'Date')}</div><b className="num">{shortDate(purchase.created_at)}</b></div>
        <div><div className="tiny muted">{L('الإجمالي', 'Total')}</div><b className="num">{money(purchase.total)}</b></div>
        <div><div className="tiny muted">{L('المدفوع', 'Paid')}</div><b className="num">{money(purchase.paid)}</b></div>
        <div><div className="tiny muted">{L('المتبقي', 'Due')}</div><b className="num" style={{ color: due ? 'var(--amber)' : 'var(--brand)' }}>{money(due)}</b></div>
      </div>
      <div className="table-wrap" style={{ border: '1px solid var(--line)', borderRadius: 12 }}>
        <table className="table">
          <thead><tr><th>{L('الصنف', 'Product')}</th><th className="center">{L('الكمية', 'Qty')}</th><th className="right">{L('التكلفة', 'Cost')}</th><th>{L('الانتهاء', 'Expiry')}</th><th className="right">{L('الإجمالي', 'Total')}</th></tr></thead>
          <tbody>
            {items.map(i => (
              <tr key={i.id}>
                <td className="strong">{i.trade_name_ar}<div className="tiny muted">{i.batch_no}</div></td>
                <td className="center num">{i.qty}</td>
                <td className="num right">{money(i.unit_cost)}</td>
                <td className="num">{shortDate(i.expiry_date)}</td>
                <td className="num right strong">{money(i.line_total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {due > 0 ? (
        <div className="row">
          <input className="input" inputMode="decimal" placeholder={L('مبلغ الدفعة', 'Payment amount')} value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))} />
          <button className="btn btn-primary" onClick={pay}>{L('تسجيل دفعة', 'Record payment')}</button>
        </div>
      ) : null}
    </Modal>
  )
}
