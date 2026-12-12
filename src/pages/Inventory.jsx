import React, { useCallback, useEffect, useState } from 'react'
import { Card, Chip, Empty, Icon, Modal, Tabs, api, money as fmt, shortDate, useUI } from '../ui.jsx'
import { AdjustModal } from './Products.jsx'

export default function Inventory () {
  const { L, money, toast, currency } = useUI()
  const [tab, setTab] = useState('expiring')
  const [days, setDays] = useState(60)
  const [batches, setBatches] = useState([])
  const [lowStock, setLowStock] = useState([])
  const [adjust, setAdjust] = useState(null)
  const [confirmWriteOff, setConfirmWriteOff] = useState(null)

  const load = useCallback(async () => {
    try {
      if (tab === 'low') {
        const res = await api.call('listProducts', { filter: 'low', limit: 300 })
        setLowStock(res.rows)
        setBatches([])
      } else {
        const rows = await api.call('listBatches', { filter: tab, days, limit: 500 })
        setBatches(rows)
        setLowStock([])
      }
    } catch (err) { toast(err.message, 'error') }
  }, [tab, days, toast])

  useEffect(() => { load() }, [load])

  useEffect(() => {
    window.__shotInventory = { setTab: (t) => setTab(t), setDays: (d) => setDays(d) }
  }, [])

  const expired = batches.filter(b => b.days_left !== null && b.days_left < 0)
  const expiredValue = expired.reduce((a, b) => a + b.value, 0)

  const writeOff = async (ids) => {
    try {
      const res = await api.call('writeOffExpired', { batch_ids: ids })
      toast(L(`تم إعدام دفعات بقيمة ${money(res.value)}`, `Wrote off ${money(res.value)} of stock`))
      setConfirmWriteOff(null)
      load()
    } catch (err) { toast(err.message, 'error') }
  }

  const exportCsv = async () => {
    const filePath = await window.saidali.saveDialog({
      title: L('تصدير الدفعات', 'Export batches'),
      defaultPath: 'batches.csv',
      filters: [{ name: 'CSV', extensions: ['csv'] }]
    })
    if (!filePath) return
    try {
      const res = await api.call('exportCsv', { type: 'batches', filePath, filter: tab })
      toast(L(`تم تصدير ${res.rows} دفعة`, `Exported ${res.rows} batches`))
    } catch (err) { toast(err.message, 'error') }
  }

  const tabs = [
    { value: 'expiring', label: L('قرب الانتهاء', 'Near expiry') },
    { value: 'expired', label: L('منتهي الصلاحية', 'Expired') },
    { value: 'low', label: L('مخزون منخفض', 'Low stock') },
    { value: 'all', label: L('كل الدفعات', 'All batches') }
  ]

  return (
    <>
      <Card>
        <div className="card-pad" style={{ paddingBottom: 14 }}>
          <div className="toolbar">
            <Tabs value={tab} onChange={setTab} items={tabs} />
            {tab === 'expiring' ? (
              <select className="select" style={{ width: 170 }} value={days} onChange={(e) => setDays(Number(e.target.value))}>
                <option value={30}>{L('خلال ٣٠ يومًا', 'within 30 days')}</option>
                <option value={60}>{L('خلال ٦٠ يومًا', 'within 60 days')}</option>
                <option value={90}>{L('خلال ٩٠ يومًا', 'within 90 days')}</option>
              </select>
            ) : null}
            <div className="grow" />
            {tab === 'expired' && expired.length ? (
              <button className="btn btn-danger" onClick={() => setConfirmWriteOff(expired)}>
                <Icon name="trash" size={16} />{L('إعدام كل المنتهي', 'Write off all expired')}
              </button>
            ) : null}
            <button className="btn btn-ghost" onClick={exportCsv}><Icon name="download" size={16} />{L('تصدير CSV', 'Export CSV')}</button>
          </div>
        </div>

        {tab === 'low' ? (
          <div className="table-wrap">
            <table className="table">
              <thead><tr>
                <th>{L('الصنف', 'Product')}</th><th>{L('التصنيف', 'Category')}</th>
                <th className="center">{L('المخزون', 'Stock')}</th><th className="center">{L('حد الطلب', 'Reorder')}</th>
                <th>{L('أقرب صلاحية', 'Nearest expiry')}</th>
              </tr></thead>
              <tbody>
                {lowStock.map(p => (
                  <tr key={p.id}>
                    <td><div className="strong">{p.trade_name_ar}</div><div className="tiny muted">{p.barcode}</div></td>
                    <td className="muted">{L(p.category_ar, p.category_en) || '—'}</td>
                    <td className="center"><Chip tone={p.stock === 0 ? 'danger' : 'warn'}>{p.stock}</Chip></td>
                    <td className="center num">{p.reorder_level}</td>
                    <td className="num">{p.nearest_expiry ? shortDate(p.nearest_expiry) : '—'}</td>
                  </tr>
                ))}
                {lowStock.length === 0 ? <tr><td colSpan={5}><Empty icon="check" title={L('لا أصناف ناقصة', 'No low stock items')} /></td></tr> : null}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="table-wrap" style={{ maxHeight: 'calc(100vh - 300px)' }}>
            <table className="table">
              <thead><tr>
                <th>{L('الصنف', 'Product')}</th><th>{L('الدفعة', 'Batch')}</th>
                <th>{L('الانتهاء', 'Expiry')}</th><th className="center">{L('المتبقي', 'Days left')}</th>
                <th className="center">{L('الكمية', 'Qty')}</th><th className="right">{L('القيمة', 'Value')}</th>
                <th>{L('المورد', 'Supplier')}</th><th />
              </tr></thead>
              <tbody>
                {batches.map(b => (
                  <tr key={b.id}>
                    <td><div className="strong">{b.trade_name_ar}</div><div className="tiny muted">{b.barcode}</div></td>
                    <td className="num muted">{b.batch_no || '—'}</td>
                    <td className="num">{shortDate(b.expiry_date)}</td>
                    <td className="center">
                      {b.days_left === null ? <span className="muted">—</span>
                        : b.days_left < 0 ? <Chip tone="danger">{L(`منتهي ${Math.abs(b.days_left)} يوم`, `${Math.abs(b.days_left)}d ago`)}</Chip>
                          : b.days_left <= 30 ? <Chip tone="warn">{b.days_left} {L('يوم', 'days')}</Chip>
                            : <Chip tone="ok">{b.days_left} {L('يوم', 'days')}</Chip>}
                    </td>
                    <td className="center num strong">{b.qty}</td>
                    <td className="num right">{fmt(b.value, currency)}</td>
                    <td className="muted small">{b.supplier_name || '—'}</td>
                    <td>
                      <div className="actions">
                        <button className="btn btn-ghost btn-sm" onClick={() => setAdjust({ batch: b, qty_change: '', reason: b.days_left < 0 ? 'expiry' : 'stocktake', note: '' })}>{L('تعديل', 'Adjust')}</button>
                        {b.days_left < 0 ? <button className="btn btn-danger btn-sm" onClick={() => setConfirmWriteOff([b])}>{L('إعدام', 'Write off')}</button> : null}
                      </div>
                    </td>
                  </tr>
                ))}
                {batches.length === 0 ? <tr><td colSpan={8}><Empty icon="layers" title={L('لا دفعات في هذا القسم', 'No batches here')} text={L('غيّر الفلتر أو المدة', 'Change the filter or range')} /></td></tr> : null}
              </tbody>
            </table>
          </div>
        )}
        <div className="card-pad" style={{ paddingTop: 10, paddingBottom: 12 }}>
          <span className="small muted">
            {tab === 'low' ? `${lowStock.length} ${L('صنفًا يحتاج إعادة طلب', 'products to reorder')}` : `${batches.length} ${L('دفعة', 'batches')}`}
            {tab === 'expired' && expired.length ? ` · ${L('قيمة المنتهي', 'expired value')} ${money(expiredValue)}` : ''}
          </span>
        </div>
      </Card>

      {adjust ? <AdjustModal adjust={adjust} setAdjust={setAdjust} onDone={() => { setAdjust(null); load() }} /> : null}

      {confirmWriteOff ? (
        <Modal title={L('إعدام دفعات منتهية', 'Write off expired batches')} onClose={() => setConfirmWriteOff(null)} width="narrow"
          footer={<>
            <button className="btn btn-ghost" onClick={() => setConfirmWriteOff(null)}>{L('إلغاء', 'Cancel')}</button>
            <button className="btn btn-danger" onClick={() => writeOff(confirmWriteOff.map(b => b.id))}>{L('تأكيد الإعدام', 'Confirm write-off')}</button>
          </>}>
          <p className="small">
            {L('سيتم تصفير الكميات وتسجيل خسارة صلاحية بقيمة', 'Quantities will be zeroed and an expiry loss recorded of')}
            <b> {money(confirmWriteOff.reduce((a, b) => a + b.value, 0))}</b>.
          </p>
          <ul className="small muted" style={{ margin: 0, paddingInlineStart: 18 }}>
            {confirmWriteOff.slice(0, 8).map(b => <li key={b.id}>{b.trade_name_ar} — {b.batch_no} ({b.qty})</li>)}
          </ul>
        </Modal>
      ) : null}
    </>
  )
}
