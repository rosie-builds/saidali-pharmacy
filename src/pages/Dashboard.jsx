import React, { useEffect, useState } from 'react'
import { Card, CardHead, Chip, Empty, Icon, Stat, api, dateTime, shortDate, useUI } from '../ui.jsx'

export default function Dashboard () {
  const { L, money, go, toast } = useUI()
  const [data, setData] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    api.call('dashboard').then(setData).catch(err => setError(err.message))
  }, [])

  if (error) return <Card pad><Empty icon="alert" title={L('تعذّر تحميل اللوحة', 'Could not load dashboard')} text={error} /></Card>
  if (!data) return <div className="muted" style={{ padding: 24 }}>{L('جارٍ التحميل…', 'Loading…')}</div>

  const max = Math.max(1, ...data.series.map(s => s.revenue))
  const today = data.today

  return (
    <>
      <div className="grid grid-4">
        <Stat
          label={L('مبيعات اليوم', "Today's sales")}
          value={money(data.day.revenue)}
          icon="wallet"
          foot={<><Chip tone="ok">{data.day.invoices} {L('فاتورة', 'invoices')}</Chip><span>{L('صافي بعد المرتجعات', 'net of returns')}</span></>}
        />
        <Stat
          label={L('ربح اليوم', "Today's profit")}
          value={money(data.day.profit)}
          icon="chart"
          tone="blue"
          foot={<span>{L('بعد خصم تكلفة الدفعات المصروفة', 'after batch cost')}</span>}
        />
        <Stat
          label={L('مبيعات الشهر', 'This month')}
          value={money(data.month.revenue)}
          icon="receipt"
          foot={<span>{data.month.invoices} {L('فاتورة منذ بداية الشهر', 'invoices this month')}</span>}
        />
        <Stat
          label={L('قيمة المخزون', 'Stock value')}
          value={money(data.inventory.cost)}
          icon="box"
          tone="amber"
          foot={<span>{L('سعر البيع', 'retail')} {money(data.inventory.retail)}</span>}
        />
      </div>

      <div className="split">
        <Card>
          <CardHead title={L('مبيعات آخر ١٤ يومًا', 'Sales — last 14 days')} hint={L('إجمالي الفواتير اليومية', 'daily invoice totals')}>
            <div className="legend">
              <span><i style={{ background: '#0e7a5b' }} />{L('يوم عادي', 'Regular day')}</span>
              <span><i style={{ background: '#c98a1b' }} />{L('اليوم', 'Today')}</span>
            </div>
          </CardHead>
          <div className="card-pad">
            <div className="bars">
              {data.series.map((s) => (
                <div className="bar-col" key={s.day} title={`${shortDate(s.day)} · ${money(s.revenue)}`}>
                  <div className={`bar ${s.day === today ? 'today' : ''}`} style={{ height: `${Math.max(3, (s.revenue / max) * 100)}%` }} />
                  <span className="bar-day">{s.day.slice(8)}/{s.day.slice(5, 7)}</span>
                </div>
              ))}
            </div>
          </div>
        </Card>

        <Card>
          <CardHead title={L('تنبيهات تحتاج انتباهك', 'Needs attention')} hint={L('صلاحية ومخزون', 'expiry & stock')} />
          <div className="card-pad" style={{ paddingTop: 6 }}>
            {data.alertsExpiry.length === 0 && data.alertsStock.length === 0 ? (
              <Empty icon="check" title={L('كل شيء تحت السيطرة', 'All clear')} text={L('لا توجد دفعات قاربت الانتهاء أو أصناف ناقصة', 'No near-expiry batches or low stock items')} />
            ) : null}
            {data.alertsExpiry.map(b => (
              <div className="list-row" key={`e${b.id}`}>
                <div className="avatar" style={{ background: b.days_left < 0 ? 'var(--red-soft)' : 'var(--amber-soft)', color: b.days_left < 0 ? 'var(--red)' : 'var(--amber)' }}>
                  <Icon name="clock" size={17} />
                </div>
                <div className="grow">
                  <div style={{ fontSize: 13.5, fontWeight: 600 }}>{b.trade_name_ar}</div>
                  <div className="tiny muted">{L('دفعة', 'batch')} {b.batch_no} · {L('ينتهي', 'expires')} {shortDate(b.expiry_date)}</div>
                </div>
                <Chip tone={b.days_left < 0 ? 'danger' : 'warn'}>
                  {b.days_left < 0 ? L(`منتهي منذ ${Math.abs(b.days_left)} يوم`, `expired ${Math.abs(b.days_left)}d ago`) : L(`باقٍ ${b.days_left} يوم`, `${b.days_left}d left`)}
                </Chip>
              </div>
            ))}
            {data.alertsStock.map(p => (
              <div className="list-row" key={`s${p.id}`}>
                <div className="avatar"><Icon name="box" size={17} /></div>
                <div className="grow">
                  <div style={{ fontSize: 13.5, fontWeight: 600 }}>{p.trade_name_ar}</div>
                  <div className="tiny muted">{L('حد الطلب', 'reorder level')} {p.reorder_level}</div>
                </div>
                <Chip tone={p.stock === 0 ? 'danger' : 'warn'}>{p.stock === 0 ? L('نفد', 'out') : `${p.stock} ${L('متبقي', 'left')}`}</Chip>
              </div>
            ))}
            <button className="btn btn-ghost btn-sm" style={{ width: '100%', marginTop: 10 }} onClick={() => go('inventory')}>
              {L('فتح شاشة المخزون', 'Open stock screen')}
              <Icon name="arrow" size={15} />
            </button>
          </div>
        </Card>
      </div>

      <div className="split">
        <Card>
          <CardHead title={L('الأكثر مبيعًا — ٣٠ يومًا', 'Top sellers — 30 days')} hint={L('مرتبة بالإيراد', 'by revenue')} />
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>{L('الصنف', 'Product')}</th>
                  <th>{L('الكمية', 'Qty')}</th>
                  <th className="right">{L('الإيراد', 'Revenue')}</th>
                  <th style={{ width: '32%' }}>{L('الحصة', 'Share')}</th>
                </tr>
              </thead>
              <tbody>
                {data.top.map(p => (
                  <tr key={p.product_name}>
                    <td className="strong">{p.product_name}</td>
                    <td className="num">{p.qty}</td>
                    <td className="num right">{money(p.revenue)}</td>
                    <td>
                      <div className="progress"><i style={{ width: `${Math.round((p.revenue / Math.max(1, data.top[0].revenue)) * 100)}%` }} /></div>
                    </td>
                  </tr>
                ))}
                {data.top.length === 0 ? <tr><td colSpan={4}><Empty title={L('لا مبيعات بعد', 'No sales yet')} /></td></tr> : null}
              </tbody>
            </table>
          </div>
        </Card>

        <Card>
          <CardHead title={L('أحدث الفواتير', 'Recent invoices')}>
            <button className="link" onClick={() => go('sales')}>{L('الكل', 'All')}</button>
          </CardHead>
          <div className="card-pad" style={{ paddingTop: 6 }}>
            {data.recent.map(s => (
              <div className="list-row" key={s.id} style={{ cursor: 'pointer' }} onClick={() => go('sales')}>
                <div className="avatar"><Icon name="receipt" size={16} /></div>
                <div className="grow">
                  <div style={{ fontSize: 13.5, fontWeight: 600 }}>{s.invoice_no}</div>
                  <div className="tiny muted">{dateTime(s.created_at)}</div>
                </div>
                <div className="num strong">{money(s.total)}</div>
              </div>
            ))}
            {data.recent.length === 0 ? <Empty title={L('لا فواتير بعد', 'No invoices yet')} /> : null}
          </div>
        </Card>
      </div>
    </>
  )
}
