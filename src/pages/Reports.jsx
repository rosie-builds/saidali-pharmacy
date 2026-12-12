import React, { useCallback, useEffect, useState } from 'react'
import { Card, CardHead, Chip, Empty, Field, Icon, Stat, api, money as fmt, shortDate, todayISO, addDaysISO, useUI } from '../ui.jsx'

export default function Reports () {
  const { L, money, currency, toast } = useUI()
  const [from, setFrom] = useState(addDaysISO(todayISO(), -29))
  const [to, setTo] = useState(todayISO())
  const [data, setData] = useState(null)
  const [top, setTop] = useState([])
  const [losses, setLosses] = useState(null)
  const [suppliers, setSuppliers] = useState([])
  const [tab, setTab] = useState('sales')

  const load = useCallback(async () => {
    try {
      const [rep, tp, loss, sup] = await Promise.all([
        api.call('salesReport', { from, to }),
        api.call('topProducts', { from, to, limit: 10 }),
        api.call('expiryLosses', { from, to }),
        api.call('supplierBalances')
      ])
      setData(rep)
      setTop(tp)
      setLosses(loss)
      setSuppliers(sup)
    } catch (err) { toast(err.message, 'error') }
  }, [from, to, toast])

  useEffect(() => { load() }, [load])

  useEffect(() => {
    window.__shotReports = {
      setRange: (f, t) => { setFrom(f); setTo(t) },
      today: () => { setFrom(todayISO()); setTo(todayISO()) },
      tab: (t) => setTab(t)
    }
  }, [])

  const presets = [
    { ar: 'اليوم', en: 'Today', f: todayISO(), t: todayISO() },
    { ar: '٧ أيام', en: '7 days', f: addDaysISO(todayISO(), -6), t: todayISO() },
    { ar: '٣٠ يومًا', en: '30 days', f: addDaysISO(todayISO(), -29), t: todayISO() },
    { ar: 'هذا الشهر', en: 'This month', f: todayISO().slice(0, 8) + '01', t: todayISO() }
  ]

  const maxRevenue = data ? Math.max(1, ...data.rows.map(r => r.revenue)) : 1
  const margin = data && data.totals.revenue ? (data.totals.profit / data.totals.revenue) * 100 : 0

  return (
    <>
      <Card>
        <div className="card-pad" style={{ paddingBottom: 14 }}>
          <div className="toolbar">
            <div className="pill-tabs">
              {presets.map(p => (
                <button key={p.en} className={from === p.f && to === p.t ? 'active' : ''} onClick={() => { setFrom(p.f); setTo(p.t) }}>{L(p.ar, p.en)}</button>
              ))}
            </div>
            <div className="row" style={{ gap: 8 }}>
              <input className="input" type="date" style={{ width: 150 }} value={from} onChange={(e) => setFrom(e.target.value)} />
              <span className="muted small">{L('إلى', 'to')}</span>
              <input className="input" type="date" style={{ width: 150 }} value={to} onChange={(e) => setTo(e.target.value)} />
            </div>
            <div className="grow" />
            <div className="pill-tabs">
              <button className={tab === 'sales' ? 'active' : ''} onClick={() => setTab('sales')}>{L('المبيعات', 'Sales')}</button>
              <button className={tab === 'products' ? 'active' : ''} onClick={() => setTab('products')}>{L('الأصناف', 'Products')}</button>
              <button className={tab === 'losses' ? 'active' : ''} onClick={() => setTab('losses')}>{L('خسائر الصلاحية', 'Expiry losses')}</button>
              <button className={tab === 'suppliers' ? 'active' : ''} onClick={() => setTab('suppliers')}>{L('الموردون', 'Suppliers')}</button>
            </div>
          </div>
        </div>
      </Card>

      {data ? (
        <div className="grid grid-4">
          <Stat label={L('إجمالي المبيعات', 'Revenue')} value={money(data.totals.revenue)} icon="wallet" foot={<span>{data.totals.invoices} {L('فاتورة', 'invoices')}</span>} />
          <Stat label={L('تكلفة المبيعات', 'Cost of goods')} value={money(data.totals.cost)} icon="box" tone="blue" foot={<span>{data.totals.units} {L('وحدة', 'units')}</span>} />
          <Stat label={L('إجمالي الربح', 'Gross profit')} value={money(data.totals.profit)} icon="chart" foot={<Chip tone="ok">{margin.toFixed(1)}% {L('هامش', 'margin')}</Chip>} />
          <Stat label={L('الخصومات والمرتجعات', 'Discounts & returns')} value={money(data.totals.discount + data.totals.refunds)} icon="receipt" tone="amber" foot={<span>{L('مرتجع', 'returns')} {money(data.totals.refunds)}</span>} />
        </div>
      ) : null}

      {tab === 'sales' && data ? (
        <div className="split">
          <Card>
            <CardHead title={L('تقرير المبيعات اليومي', 'Daily sales report')} hint={`${shortDate(from)} — ${shortDate(to)}`} />
            <div className="table-wrap" style={{ maxHeight: 420 }}>
              <table className="table">
                <thead><tr>
                  <th>{L('اليوم', 'Day')}</th><th className="center">{L('فواتير', 'Invoices')}</th>
                  <th className="center">{L('وحدات', 'Units')}</th><th className="right">{L('المبيعات', 'Revenue')}</th>
                  <th className="right">{L('التكلفة', 'Cost')}</th><th className="right">{L('الربح', 'Profit')}</th>
                </tr></thead>
                <tbody>
                  {data.rows.map(r => (
                    <tr key={r.day}>
                      <td className="strong num">{shortDate(r.day)}</td>
                      <td className="center num">{r.invoices}</td>
                      <td className="center num">{r.units}</td>
                      <td className="num right">{money(r.revenue)}</td>
                      <td className="num right muted">{money(r.cost)}</td>
                      <td className="num right strong" style={{ color: r.profit >= 0 ? 'var(--brand)' : 'var(--red)' }}>{money(r.profit)}</td>
                    </tr>
                  ))}
                  {data.rows.length === 0 ? <tr><td colSpan={6}><Empty title={L('لا مبيعات في الفترة', 'No sales in range')} /></td></tr> : null}
                </tbody>
                {data.rows.length ? (
                  <tfoot>
                    <tr style={{ background: '#f8fbf7' }}>
                      <td className="strong">{L('الإجمالي', 'Total')}</td>
                      <td className="center num strong">{data.totals.invoices}</td>
                      <td className="center num strong">{data.totals.units}</td>
                      <td className="num right strong">{money(data.totals.revenue)}</td>
                      <td className="num right strong">{money(data.totals.cost)}</td>
                      <td className="num right strong">{money(data.totals.profit)}</td>
                    </tr>
                  </tfoot>
                ) : null}
              </table>
            </div>
          </Card>

          <div className="stack">
            <Card>
              <CardHead title={L('المبيعات حسب طريقة الدفع', 'Revenue by payment method')} />
              <div className="card-pad" style={{ paddingTop: 8 }}>
                {data.byMethod.map(m => (
                  <div key={m.payment_method} style={{ marginBottom: 12 }}>
                    <div className="between small"><span>{m.payment_method === 'cash' ? L('نقدي', 'Cash') : m.payment_method === 'card' ? L('بطاقة', 'Card') : L('محفظة', 'Wallet')}</span><b className="num">{money(m.total)}</b></div>
                    <div className="progress" style={{ marginTop: 6 }}><i style={{ width: `${(m.total / Math.max(1, data.totals.revenue)) * 100}%` }} /></div>
                  </div>
                ))}
                {data.byMethod.length === 0 ? <Empty title={L('لا بيانات', 'No data')} /> : null}
              </div>
            </Card>
            <Card>
              <CardHead title={L('أعلى أيام البيع', 'Best days')} />
              <div className="card-pad" style={{ paddingTop: 6 }}>
                {[...data.rows].sort((a, b) => b.revenue - a.revenue).slice(0, 5).map(r => (
                  <div className="list-row" key={r.day}>
                    <div className="avatar"><Icon name="chart" size={16} /></div>
                    <div className="grow small">{shortDate(r.day)}</div>
                    <div className="num strong small">{money(r.revenue)}</div>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </div>
      ) : null}

      {tab === 'products' ? (
        <Card>
          <CardHead title={L('الأصناف الأكثر بيعًا', 'Top selling products')} hint={`${shortDate(from)} — ${shortDate(to)}`} />
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>{L('الصنف', 'Product')}</th><th className="center">{L('الكمية', 'Qty')}</th><th className="right">{L('الإيراد', 'Revenue')}</th><th className="right">{L('الربح', 'Profit')}</th><th style={{ width: '28%' }}>{L('الحصة', 'Share')}</th></tr></thead>
              <tbody>
                {top.map(t => (
                  <tr key={t.product_id || t.product_name}>
                    <td className="strong">{t.product_name}</td>
                    <td className="center num">{t.qty}</td>
                    <td className="num right">{money(t.revenue)}</td>
                    <td className="num right">{money(t.profit)}</td>
                    <td><div className="progress"><i style={{ width: `${(t.revenue / Math.max(1, top[0].revenue)) * 100}%` }} /></div></td>
                  </tr>
                ))}
                {top.length === 0 ? <tr><td colSpan={5}><Empty title={L('لا مبيعات', 'No sales')} /></td></tr> : null}
              </tbody>
            </table>
          </div>
        </Card>
      ) : null}

      {tab === 'losses' && losses ? (
        <div className="split">
          <Card>
            <CardHead title={L('خسائر الصلاحية المسجلة', 'Recorded expiry losses')} hint={`${shortDate(from)} — ${shortDate(to)}`} />
            <div className="table-wrap" style={{ maxHeight: 420 }}>
              <table className="table">
                <thead><tr><th>{L('التاريخ', 'Date')}</th><th>{L('الصنف', 'Product')}</th><th>{L('الدفعة', 'Batch')}</th><th className="center">{L('الكمية', 'Qty')}</th><th className="right">{L('القيمة', 'Value')}</th></tr></thead>
                <tbody>
                  {losses.rows.map(r => (
                    <tr key={r.id}>
                      <td className="num small">{shortDate(r.created_at)}</td>
                      <td className="strong">{r.trade_name_ar}</td>
                      <td className="num muted small">{r.batch_no || '—'}</td>
                      <td className="center num">{Math.abs(r.qty_change)}</td>
                      <td className="num right">{money(r.value)}</td>
                    </tr>
                  ))}
                  {losses.rows.length === 0 ? <tr><td colSpan={5}><Empty icon="check" title={L('لا خسائر مسجلة', 'No losses recorded')} text={L('استخدم زر الإعدام في شاشة المخزون', 'Use write-off on the stock screen')} /></td></tr> : null}
                </tbody>
              </table>
            </div>
          </Card>
          <div className="stack">
            <div className="card stat red">
              <div className="stat-icon"><Icon name="alert" size={17} /></div>
              <div className="stat-label">{L('قيمة المنتهي الموجود حاليًا', 'Expired stock on hand')}</div>
              <div className="stat-value">{money(losses.expiredValue)}</div>
              <div className="stat-foot">{losses.expiredStock.length} {L('دفعة تحتاج إعدام', 'batches to write off')}</div>
            </div>
            <Card>
              <CardHead title={L('دفعات منتهية في المخزون', 'Expired batches in stock')} />
              <div className="card-pad" style={{ paddingTop: 6, maxHeight: 260, overflowY: 'auto' }}>
                {losses.expiredStock.map(b => (
                  <div className="list-row" key={b.id}>
                    <div className="grow small">{b.trade_name_ar}<div className="tiny muted">{b.batch_no} · {shortDate(b.expiry_date)}</div></div>
                    <Chip tone="danger">{b.qty}</Chip>
                  </div>
                ))}
                {losses.expiredStock.length === 0 ? <Empty icon="check" title={L('لا شيء منتهٍ', 'Nothing expired')} /> : null}
              </div>
            </Card>
          </div>
        </div>
      ) : null}

      {tab === 'suppliers' ? (
        <Card>
          <CardHead title={L('أرصدة الموردين', 'Supplier balances')} hint={L('المشتريات ناقص المدفوعات', 'purchases minus payments')} />
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>{L('المورد', 'Supplier')}</th><th className="center">{L('الفواتير', 'Invoices')}</th><th className="right">{L('المشتريات', 'Purchases')}</th><th className="right">{L('المدفوع', 'Paid')}</th><th className="right">{L('الرصيد', 'Balance')}</th></tr></thead>
              <tbody>
                {suppliers.map(s => (
                  <tr key={s.id}>
                    <td className="strong">{s.name}</td>
                    <td className="center num">{s.invoices}</td>
                    <td className="num right">{money(s.purchases_total)}</td>
                    <td className="num right">{money(s.purchases_paid + s.payments_total)}</td>
                    <td className="num right strong">{money(s.balance)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : null}
    </>
  )
}
