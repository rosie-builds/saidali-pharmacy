import React, { useCallback, useEffect, useState } from 'react'
import { Card, Chip, Empty, Field, Icon, Modal, api, dateTime, money as fmt, shortDate, todayISO, addDaysISO, useUI } from '../ui.jsx'
import { Receipt } from './POS.jsx'

const RANGES = [
  { key: 'today', ar: 'اليوم', en: 'Today', days: 0 },
  { key: '7', ar: '٧ أيام', en: '7 days', days: 6 },
  { key: '30', ar: '٣٠ يومًا', en: '30 days', days: 29 },
  { key: 'all', ar: 'الكل', en: 'All', days: null }
]

export default function Sales () {
  const { L, money, currency, toast } = useUI()
  const [range, setRange] = useState('today')
  const [q, setQ] = useState('')
  const [rows, setRows] = useState([])
  const [summary, setSummary] = useState({ revenue: 0, count: 0, refunds: 0 })
  const [receipt, setReceipt] = useState(null)
  const [returning, setReturning] = useState(null)

  const load = useCallback(async () => {
    const spec = RANGES.find(r => r.key === range)
    const payload = { q, limit: 300 }
    if (spec && spec.days !== null) {
      payload.from = spec.days === 0 ? todayISO() : addDaysISO(todayISO(), -spec.days)
      payload.to = todayISO()
    }
    try {
      const res = await api.call('listSales', payload)
      setRows(res.rows)
      setSummary(res.summary)
    } catch (err) { toast(err.message, 'error') }
  }, [range, q, toast])

  useEffect(() => { const id = setTimeout(load, 120); return () => clearTimeout(id) }, [load])

  const openSale = async (id) => {
    try { setReceipt(await api.call('getSale', id)) } catch (err) { toast(err.message, 'error') }
  }

  useEffect(() => {
    window.__shotSales = { openLatest: () => { if (rows[0]) openSale(rows[0].id) }, setRange }
  }, [rows])

  const exportCsv = async () => {
    const filePath = await window.saidali.saveDialog({
      title: L('تصدير المبيعات', 'Export sales'),
      defaultPath: 'sales.csv',
      filters: [{ name: 'CSV', extensions: ['csv'] }]
    })
    if (!filePath) return
    const spec = RANGES.find(r => r.key === range)
    try {
      const res = await api.call('exportCsv', {
        type: 'sales',
        filePath,
        from: spec && spec.days !== null ? (spec.days === 0 ? todayISO() : addDaysISO(todayISO(), -spec.days)) : undefined,
        to: todayISO()
      })
      toast(L(`تم تصدير ${res.rows} فاتورة`, `Exported ${res.rows} invoices`))
    } catch (err) { toast(err.message, 'error') }
  }

  return (
    <>
      <Card>
        <div className="card-pad" style={{ paddingBottom: 14 }}>
          <div className="toolbar">
            <div className="pill-tabs">
              {RANGES.map(r => (
                <button key={r.key} className={range === r.key ? 'active' : ''} onClick={() => setRange(r.key)}>{L(r.ar, r.en)}</button>
              ))}
            </div>
            <div className="input-group grow">
              <Icon name="search" size={17} />
              <input className="input" placeholder={L('رقم الفاتورة أو اسم العميل…', 'Invoice number or customer…')} value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <div className="small muted">
              {summary.count} {L('فاتورة', 'invoices')} · <b>{money(summary.revenue)}</b>
              {summary.refunds ? ` · ${L('مرتجع', 'refunds')} ${money(summary.refunds)}` : ''}
            </div>
            <button className="btn btn-ghost" onClick={exportCsv}><Icon name="download" size={16} />{L('تصدير CSV', 'Export CSV')}</button>
          </div>
        </div>
        <div className="table-wrap" style={{ maxHeight: 'calc(100vh - 300px)' }}>
          <table className="table">
            <thead><tr>
              <th>{L('الفاتورة', 'Invoice')}</th>
              <th>{L('التاريخ', 'Date')}</th>
              <th className="center">{L('البنود', 'Lines')}</th>
              <th className="center">{L('الوحدات', 'Units')}</th>
              <th className="right">{L('الإجمالي', 'Total')}</th>
              <th>{L('الدفع', 'Payment')}</th>
              <th>{L('الحالة', 'Status')}</th>
              <th />
            </tr></thead>
            <tbody>
              {rows.map(s => (
                <tr key={s.id} className="row-click" onClick={() => openSale(s.id)}>
                  <td className="strong num">{s.invoice_no}</td>
                  <td className="num muted small">{dateTime(s.created_at)}</td>
                  <td className="center num">{s.lines}</td>
                  <td className="center num">{s.units}</td>
                  <td className="num right strong">{fmt(s.total, currency)}</td>
                  <td className="small muted">{s.payment_method === 'cash' ? L('نقدي', 'Cash') : s.payment_method === 'card' ? L('بطاقة', 'Card') : L('محفظة', 'Wallet')}</td>
                  <td>
                    {s.status === 'returned' ? <Chip tone="danger">{L('مرتجع', 'Returned')}</Chip>
                      : s.status === 'partial_return' ? <Chip tone="warn">{L('مرتجع جزئي', 'Partial return')}</Chip>
                        : <Chip tone="ok">{L('مكتملة', 'Completed')}</Chip>}
                  </td>
                  <td>
                    <div className="actions">
                      <button className="btn btn-ghost btn-sm" onClick={(e) => { e.stopPropagation(); openSale(s.id) }}><Icon name="receipt" size={14} /></button>
                      <button className="btn btn-ghost btn-sm" onClick={(e) => { e.stopPropagation(); setReturning(s.id) }}>{L('مرتجع', 'Return')}</button>
                    </div>
                  </td>
                </tr>
              ))}
              {rows.length === 0 ? <tr><td colSpan={8}><Empty icon="receipt" title={L('لا فواتير في هذه الفترة', 'No invoices in this range')} text={L('ابدأ بيعًا جديدًا من نقطة البيع', 'Start a sale from the POS')} /></td></tr> : null}
            </tbody>
          </table>
        </div>
      </Card>

      {receipt ? (
        <div>
          <Receipt data={receipt} onClose={() => setReceipt(null)} L={L} currency={currency} />
        </div>
      ) : null}

      {returning ? (
        <ReturnModal saleId={returning} onClose={() => setReturning(null)} onDone={() => { setReturning(null); load() }} />
      ) : null}
    </>
  )
}

function ReturnModal ({ saleId, onClose, onDone }) {
  const { L, money, toast } = useUI()
  const [data, setData] = useState(null)
  const [qty, setQty] = useState({})
  const [reason, setReason] = useState('')
  const [restock, setRestock] = useState(true)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    api.call('getSale', saleId).then(setData).catch(err => toast(err.message, 'error'))
  }, [saleId, toast])

  if (!data) return null
  const items = data.items.filter(i => i.qty - i.returned_qty > 0)
  const refund = items.reduce((a, i) => a + (Number(qty[i.id]) || 0) * i.unit_price, 0)

  const submit = async () => {
    const lines = items.filter(i => Number(qty[i.id]) > 0).map(i => ({ sale_item_id: i.id, qty: Number(qty[i.id]) }))
    if (!lines.length) { toast(L('حدد الكميات المرتجعة', 'Choose quantities to return'), 'error'); return }
    setBusy(true)
    try {
      await api.call('returnSale', { sale_id: saleId, items: lines, reason, restock })
      toast(L('تم تسجيل المرتجع', 'Return recorded'))
      onDone()
    } catch (err) { toast(err.message, 'error') } finally { setBusy(false) }
  }

  return (
    <Modal title={`${L('مرتجع من الفاتورة', 'Return from')} ${data.sale.invoice_no}`} onClose={onClose} width="wide"
      footer={<>
        <button className="btn btn-ghost" onClick={onClose}>{L('إلغاء', 'Cancel')}</button>
        <button className="btn btn-primary" disabled={busy} onClick={submit}>{L('تسجيل المرتجع', 'Record return')}</button>
      </>}>
      <div className="table-wrap" style={{ border: '1px solid var(--line)', borderRadius: 12 }}>
        <table className="table">
          <thead><tr><th>{L('الصنف', 'Product')}</th><th className="center">{L('المباع', 'Sold')}</th><th className="center">{L('مرتجع سابقًا', 'Returned')}</th><th style={{ width: 110 }}>{L('كمية الإرجاع', 'Return qty')}</th><th className="right">{L('السعر', 'Price')}</th></tr></thead>
          <tbody>
            {items.map(i => (
              <tr key={i.id}>
                <td className="strong">{i.product_name}</td>
                <td className="center num">{i.qty}</td>
                <td className="center num muted">{i.returned_qty}</td>
                <td><input className="input" style={{ height: 32 }} inputMode="numeric" value={qty[i.id] || ''} onChange={(e) => setQty({ ...qty, [i.id]: e.target.value.replace(/\D/g, '') })} placeholder="0" /></td>
                <td className="num right">{money(i.unit_price)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Field label={L('سبب الإرجاع', 'Return reason')}>
        <input className="input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder={L('مثال: خطأ في الصنف، عيب صناعي', 'e.g. wrong item, manufacturing defect')} />
      </Field>
      <label className="check">
        <input type="checkbox" checked={restock} onChange={(e) => setRestock(e.target.checked)} />
        {L('إعادة الأصناف للمخزون', 'Put items back in stock')}
      </label>
      <div className="between" style={{ background: 'var(--amber-soft)', padding: '12px 16px', borderRadius: 12 }}>
        <span>{L('قيمة المرتجع', 'Refund value')}</span>
        <b style={{ fontFamily: 'var(--font-display)', fontSize: 20 }}>{money(refund)}</b>
      </div>
    </Modal>
  )
}
