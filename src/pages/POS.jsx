import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Card, Chip, Empty, Field, Icon, Modal, api, dateTime, money as fmt, shortDate, useUI } from '../ui.jsx'

const PAY_METHODS = [
  { value: 'cash', ar: 'نقدي', en: 'Cash' },
  { value: 'card', ar: 'بطاقة', en: 'Card' },
  { value: 'wallet', ar: 'محفظة إلكترونية', en: 'Wallet' }
]

export function Receipt ({ data, onClose, L, currency }) {
  const { sale, items, settings } = data
  const m = (n) => fmt(n, currency)
  return (
    <Modal
      title={L('إيصال البيع', 'Sales receipt')}
      onClose={onClose}
      width="narrow"
      footer={(
        <>
          <button className="btn btn-ghost" onClick={onClose}>{L('إغلاق', 'Close')}</button>
          <button className="btn btn-primary" onClick={() => window.print()}>
            <Icon name="print" size={16} />{L('طباعة', 'Print')}
          </button>
        </>
      )}
    >
      <div className="receipt" id="receipt">
        <h4>{settings.pharmacy_name || 'صيدلية'}</h4>
        <div className="r-sub">{settings.pharmacy_address || ''}</div>
        <div className="r-sub">{settings.pharmacy_phone || ''}</div>
        <div className="dash" />
        <div className="r-row"><span>{L('فاتورة', 'Invoice')}</span><b>{sale.invoice_no}</b></div>
        <div className="r-row"><span>{L('التاريخ', 'Date')}</span><span>{dateTime(sale.created_at)}</span></div>
        <div className="r-row"><span>{L('الدفع', 'Payment')}</span><span>{PAY_METHODS.find(p => p.value === sale.payment_method)?.[L('ar', 'en')] || sale.payment_method}</span></div>
        <div className="dash" />
        <table>
          <thead>
            <tr>
              <th>{L('الصنف', 'Item')}</th>
              <th>{L('كمية', 'Qty')}</th>
              <th style={{ textAlign: 'end' }}>{L('الإجمالي', 'Total')}</th>
            </tr>
          </thead>
          <tbody>
            {items.map(it => (
              <tr key={it.id}>
                <td>
                  {it.product_name}
                  <div style={{ fontSize: 9.5, color: '#6b7d75' }}>{it.qty} × {m(it.unit_price)}</div>
                </td>
                <td>{it.qty}</td>
                <td style={{ textAlign: 'end' }}>{m(it.line_total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="dash" />
        <div className="r-row"><span>{L('المجموع', 'Subtotal')}</span><span>{m(sale.subtotal)}</span></div>
        {sale.discount ? <div className="r-row"><span>{L('خصم', 'Discount')}</span><span>-{m(sale.discount)}</span></div> : null}
        {sale.tax_amount ? <div className="r-row"><span>{L('ضريبة', 'Tax')} {sale.tax_rate}%</span><span>{m(sale.tax_amount)}</span></div> : null}
        <div className="dash" />
        <div className="r-total"><span>{L('الإجمالي', 'Total')}</span><span>{m(sale.total)}</span></div>
        <div className="r-row" style={{ marginTop: 6 }}><span>{L('المدفوع', 'Paid')}</span><span>{m(sale.paid)}</span></div>
        <div className="r-row"><span>{L('الباقي', 'Change')}</span><span>{m(sale.change_amount)}</span></div>
        <div className="dash" />
        <div className="r-foot">{settings.receipt_footer || ''}</div>
        <div className="r-code">{sale.invoice_no.replace(/\D/g, '')} {String(sale.id).padStart(6, '0')}</div>
      </div>
    </Modal>
  )
}

export default function POS () {
  const { L, settings, currency, toast, refreshBadges } = useUI()
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [cart, setCart] = useState([])
  const [discount, setDiscount] = useState('')
  const [method, setMethod] = useState('cash')
  const [payOpen, setPayOpen] = useState(false)
  const [paid, setPaid] = useState('')
  const [customer, setCustomer] = useState('')
  const [busy, setBusy] = useState(false)
  const [receipt, setReceipt] = useState(null)
  const searchRef = useRef(null)
  const qtyRef = useRef(null)

  const taxRate = Number(settings.tax_rate || 0)

  const load = useCallback(async (q) => {
    try {
      const rows = await api.call('searchPos', { q, limit: 24 })
      setResults(rows)
    } catch (err) { toast(err.message, 'error') }
  }, [toast])

  useEffect(() => { load('') }, [load])
  useEffect(() => { searchRef.current?.focus() }, [])

  useEffect(() => {
    const id = setTimeout(() => load(query), 120)
    return () => clearTimeout(id)
  }, [query, load])

  const addProduct = useCallback((product, qty = 1) => {
    if (!product) return
    if (product.stock <= 0) { toast(L('هذا الصنف غير متوفر في المخزون', 'This item is out of stock'), 'error'); return }
    setCart(prev => {
      const found = prev.find(l => l.product_id === product.id)
      if (found) {
        if (found.qty + qty > product.stock) {
          toast(L(`المتاح من ${product.trade_name_ar} هو ${product.stock} فقط`, `Only ${product.stock} of ${product.trade_name_en || product.trade_name_ar} in stock`), 'error')
          return prev
        }
        return prev.map(l => l.product_id === product.id ? { ...l, qty: l.qty + qty } : l)
      }
      return [...prev, {
        product_id: product.id,
        name: product.trade_name_ar,
        nameEn: product.trade_name_en,
        unit: product.unit,
        price: product.price,
        qty,
        stock: product.stock,
        barcode: product.barcode,
        expiry: product.nearest_expiry
      }]
    })
  }, [L, toast])

  const submitSearch = async (e) => {
    if (e.key !== 'Enter') return
    const code = query.trim()
    if (!code) return
    const rows = await api.call('searchPos', { q: code, limit: 1 })
    if (rows.length) {
      addProduct(rows[0], 1)
      setQuery('')
    } else {
      toast(L('لا يوجد صنف بهذا الباركود أو الاسم', 'No product matches that code'), 'error')
    }
  }

  const setQty = (productId, qty) => {
    setCart(prev => prev.flatMap(l => {
      if (l.product_id !== productId) return [l]
      const next = Math.min(qty, l.stock)
      return next <= 0 ? [] : [{ ...l, qty: next }]
    }))
  }

  const totals = useMemo(() => {
    const subtotal = cart.reduce((a, l) => a + l.price * l.qty, 0)
    const disc = Math.min(subtotal, Number(discount) || 0)
    const taxable = subtotal - disc
    const tax = taxable * taxRate / 100
    const total = taxable + tax
    return { subtotal, discount: disc, tax, total, units: cart.reduce((a, l) => a + l.qty, 0) }
  }, [cart, discount, taxRate])

  const openPay = () => {
    if (!cart.length) { toast(L('السلة فارغة', 'Cart is empty'), 'error'); return }
    setPaid(String(Math.ceil(totals.total)))
    setPayOpen(true)
  }

  const finishSale = async () => {
    setBusy(true)
    try {
      const payload = {
        items: cart.map(l => ({ product_id: l.product_id, qty: l.qty, unit_price: l.price })),
        discount: totals.discount,
        tax_rate: taxRate,
        payment_method: method,
        paid: method === 'cash' ? Number(paid) || totals.total : totals.total,
        customer_name: customer || null
      }
      const data = await api.call('createSale', payload)
      setPayOpen(false)
      setCart([])
      setDiscount('')
      setCustomer('')
      setReceipt(data)
      refreshBadges()
      toast(L(`تم حفظ الفاتورة ${data.sale.invoice_no}`, `Invoice ${data.sale.invoice_no} saved`))
      load('')
      setTimeout(() => searchRef.current?.focus(), 50)
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'F2') { e.preventDefault(); searchRef.current?.focus() }
      if (e.key === 'F9') { e.preventDefault(); openPay() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  useEffect(() => {
    window.__shotPos = {
      add: async (barcode, qty = 1) => {
        const rows = await api.call('searchPos', { q: barcode, limit: 1 })
        if (rows.length) addProduct(rows[0], qty)
      },
      search: (text) => setQuery(text),
      openPay,
      clear: () => setCart([])
    }
  }, [addProduct, openPay])

  const change = Math.max(0, (Number(paid) || 0) - totals.total)

  return (
    <>
      <div className="pos">
        <div className="pos-left">
          <Card pad>
            <div className="input-group search-lg">
              <Icon name="barcode" size={20} />
              <input
                ref={searchRef}
                className="input"
                placeholder={L('امسح الباركود أو ابحث بالاسم أو المادة الفعالة…', 'Scan a barcode or search by name…')}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={submitSearch}
              />
            </div>
            <div className="row small muted" style={{ marginTop: 10, gap: 16 }}>
              <span><b>F2</b> {L('البحث', 'Search')}</span>
              <span><b>F9</b> {L('الدفع', 'Pay')}</span>
              <span>{L('قارئ الباركود يعمل مباشرة — امسح والصنف يُضاف للسلة', 'Scanner-ready: scan and the item lands in the cart')}</span>
            </div>
          </Card>

          <Card>
            <div className="card-head">
              <h3>{query ? L('نتائج البحث', 'Search results') : L('الأصناف', 'Products')}</h3>
              <span className="hint">{results.length} {L('صنف', 'items')}</span>
            </div>
            <div className="card-pad">
              {results.length === 0 ? (
                <Empty icon="search" title={L('لا نتائج', 'Nothing found')} text={L('جرّب اسمًا آخر أو امسح الباركود', 'Try another name or scan the barcode')} />
              ) : (
                <div className="pos-grid">
                  {results.map(p => (
                    <button key={p.id} className={`product-tile ${p.stock <= 0 ? 'out' : ''}`} onClick={() => addProduct(p)}>
                      <div className="name">{p.trade_name_ar}</div>
                      <div className="sci">{p.scientific_name || p.trade_name_en || p.unit}</div>
                      <div className="foot">
                        <span className="price">{fmt(p.price, currency)}</span>
                        {p.stock <= 0
                          ? <Chip tone="danger">{L('نفد', 'Out')}</Chip>
                          : p.stock <= p.reorder_level
                            ? <Chip tone="warn">{p.stock} {L('متبقي', 'left')}</Chip>
                            : <Chip tone="ok">{p.stock} {L('متاح', 'in stock')}</Chip>}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </Card>
        </div>

        <Card className="cart">
          <div className="cart-head">
            <Icon name="cart" size={18} />
            <h3 style={{ fontSize: 16 }}>{L('سلة البيع', 'Cart')}</h3>
            <span className="hint">{totals.units} {L('وحدة', 'units')}</span>
            {cart.length ? <button className="link" style={{ marginInlineStart: 'auto' }} onClick={() => setCart([])}>{L('تفريغ', 'Clear')}</button> : null}
          </div>
          <div className="cart-lines">
            {cart.length === 0 ? (
              <div className="empty-cart">
                <Icon name="barcode" size={28} />
                <div>{L('السلة فارغة — ابدأ بمسح باركود', 'Empty cart — scan a barcode to start')}</div>
              </div>
            ) : cart.map(l => (
              <div className="cart-line" key={l.product_id}>
                <div className="cl-main">
                  <div className="title">{l.name}</div>
                  <div className="meta">{fmt(l.price, currency)} · {L('متاح', 'stock')} {l.stock}{l.expiry ? ` · ${L('صلاحية', 'exp')} ${shortDate(l.expiry)}` : ''}</div>
                </div>
                <div className="cl-side">
                  <div className="line-total">{fmt(l.price * l.qty, currency)}</div>
                  <div className="controls">
                    <button className="qty-btn" onClick={() => setQty(l.product_id, l.qty - 1)}>−</button>
                    <span className="qty-val">{l.qty}</span>
                    <button className="qty-btn" onClick={() => setQty(l.product_id, l.qty + 1)}>+</button>
                  </div>
                </div>
              </div>
            ))}
          </div>
          <div className="cart-foot">
            <div className="totals-row"><span>{L('المجموع', 'Subtotal')}</span><span className="v">{fmt(totals.subtotal, currency)}</span></div>
            <div className="totals-row">
              <span>{L('خصم', 'Discount')}</span>
              <input
                className="input discount-input" inputMode="decimal" placeholder="0"
                value={discount} onChange={(e) => setDiscount(e.target.value.replace(/[^\d.]/g, ''))}
              />
            </div>
            {taxRate ? <div className="totals-row"><span>{L('ضريبة', 'Tax')} {taxRate}%</span><span className="v">{fmt(totals.tax, currency)}</span></div> : null}
            <div className="totals-row grand"><span>{L('الإجمالي', 'Total')}</span><span className="v">{fmt(totals.total, currency)}</span></div>
            <div className="pay-actions">
              <button className="btn btn-primary btn-lg" disabled={!cart.length} onClick={openPay}>
                <Icon name="wallet" size={18} />
                {L('تحصيل الدفع', 'Take payment')}
              </button>
              <button className="btn btn-ghost btn-lg" onClick={() => setCart([])} title={L('إلغاء', 'Cancel')}>
                <Icon name="x" size={17} />
              </button>
            </div>
          </div>
        </Card>
      </div>

      {payOpen ? (
        <Modal
          title={L('إتمام الدفع', 'Complete payment')}
          onClose={() => setPayOpen(false)}
          width="narrow"
          footer={(
            <>
              <button className="btn btn-ghost" onClick={() => setPayOpen(false)}>{L('رجوع', 'Back')}</button>
              <button className="btn btn-primary" disabled={busy} onClick={finishSale}>
                <Icon name="check" size={16} />{busy ? L('جارٍ الحفظ…', 'Saving…') : L('تأكيد البيع', 'Confirm sale')}
              </button>
            </>
          )}
        >
          <div className="between" style={{ background: 'var(--brand-soft)', padding: '14px 16px', borderRadius: 12 }}>
            <span>{L('المطلوب', 'Due')}</span>
            <b style={{ fontFamily: 'var(--font-display)', fontSize: 24 }}>{fmt(totals.total, currency)}</b>
          </div>
          <Field label={L('طريقة الدفع', 'Payment method')}>
            <div className="pill-tabs" style={{ width: '100%' }}>
              {PAY_METHODS.map(p => (
                <button key={p.value} className={method === p.value ? 'active' : ''} onClick={() => setMethod(p.value)} style={{ flex: 1 }}>
                  {L(p.ar, p.en)}
                </button>
              ))}
            </div>
          </Field>
          {method === 'cash' ? (
            <div className="form-grid">
              <Field label={L('المدفوع', 'Amount received')}>
                <input ref={qtyRef} className="input" inputMode="decimal" value={paid} onChange={(e) => setPaid(e.target.value.replace(/[^\d.]/g, ''))} autoFocus />
              </Field>
              <Field label={L('الباقي للعميل', 'Change due')}>
                <div className="input" style={{ display: 'flex', alignItems: 'center', background: '#f1f6f1' }}>{fmt(change, currency)}</div>
              </Field>
            </div>
          ) : null}
          <Field label={L('اسم العميل (اختياري)', 'Customer name (optional)')}>
            <input className="input" value={customer} onChange={(e) => setCustomer(e.target.value)} />
          </Field>
          <div className="small muted">{cart.length} {L('صنف', 'items')} · {totals.units} {L('وحدة', 'units')}</div>
        </Modal>
      ) : null}

      {receipt ? <Receipt data={receipt} onClose={() => setReceipt(null)} L={L} currency={currency} /> : null}
    </>
  )
}
