import React, { useEffect, useState } from 'react'
import { Card, CardHead, Chip, Empty, Field, Icon, Modal, api, useUI } from '../ui.jsx'

const SECTIONS = [
  { key: 'general', ar: 'بيانات الصيدلية', en: 'Pharmacy profile' },
  { key: 'receipt', ar: 'الإيصال والضريبة', en: 'Receipt & tax' },
  { key: 'data', ar: 'النسخ الاحتياطي والبيانات', en: 'Backup & data' },
  { key: 'about', ar: 'عن البرنامج', en: 'About' }
]

export default function Settings () {
  const { L, toast, reloadSettings, settings } = useUI()
  const [section, setSection] = useState('general')
  const [form, setForm] = useState(null)
  const [meta, setMeta] = useState(null)
  const [busy, setBusy] = useState(false)
  const [importResult, setImportResult] = useState(null)

  useEffect(() => { setForm({ ...settings }) }, [settings])
  useEffect(() => { api.call('meta').then(setMeta).catch(() => {}) }, [])
  useEffect(() => {
    window.saidali.info().then((info) => setMeta(m => ({ ...(m || {}), ...info }))).catch(() => {})
  }, [])

  if (!form) return null
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })

  const save = async () => {
    setBusy(true)
    try {
      await api.call('saveSettings', form)
      await reloadSettings()
      toast(L('تم حفظ الإعدادات', 'Settings saved'))
    } catch (err) { toast(err.message, 'error') } finally { setBusy(false) }
  }

  const exportBackup = async () => {
    const filePath = await window.saidali.saveDialog({
      title: L('نسخة احتياطية كاملة', 'Full backup'),
      defaultPath: `saidali-backup-${new Date().toISOString().slice(0, 10)}.json`,
      filters: [{ name: 'JSON', extensions: ['json'] }]
    })
    if (!filePath) return
    try {
      const res = await api.call('exportBackup', { filePath })
      toast(L(`تم حفظ النسخة (${res.counts.products} صنف، ${res.counts.sales} فاتورة)`, `Backup saved (${res.counts.products} products, ${res.counts.sales} sales)`))
    } catch (err) { toast(err.message, 'error') }
  }

  const importBackup = async () => {
    const filePath = await window.saidali.openDialog({
      title: L('اختيار نسخة احتياطية', 'Choose a backup'),
      filters: [{ name: 'JSON', extensions: ['json'] }]
    })
    if (!filePath) return
    if (!window.confirm(L('سيتم استبدال البيانات الحالية بالنسخة المختارة. هل نكمل؟', 'Current data will be replaced by this backup. Continue?'))) return
    try {
      const res = await api.call('importBackup', { filePath })
      toast(L(`تم الاستيراد: ${res.meta.counts.products} صنف و${res.meta.counts.sales} فاتورة`, `Imported ${res.meta.counts.products} products and ${res.meta.counts.sales} sales`))
      reloadSettings()
      api.call('meta').then(setMeta)
    } catch (err) { toast(err.message, 'error') }
  }

  const exportCsv = async (type) => {
    const filePath = await window.saidali.saveDialog({
      title: type === 'products' ? L('تصدير الأصناف', 'Export products') : L('تصدير المبيعات', 'Export sales'),
      defaultPath: `${type}.csv`,
      filters: [{ name: 'CSV', extensions: ['csv'] }]
    })
    if (!filePath) return
    try {
      const res = await api.call('exportCsv', { type, filePath })
      toast(L(`تم تصدير ${res.rows} صفًا`, `Exported ${res.rows} rows`))
    } catch (err) { toast(err.message, 'error') }
  }

  const importProducts = async () => {
    const filePath = await window.saidali.openDialog({
      title: L('استيراد أصناف من CSV', 'Import products from CSV'),
      filters: [{ name: 'CSV', extensions: ['csv'] }]
    })
    if (!filePath) return
    try {
      const res = await api.call('importProductsCsv', { filePath })
      setImportResult(res)
      toast(L(`تم الاستيراد: ${res.inserted} جديد و${res.updated} محدّث`, `Imported: ${res.inserted} new, ${res.updated} updated`))
    } catch (err) { toast(err.message, 'error') }
  }

  const loadDemo = async () => {
    if (!window.confirm(L('سيتم استبدال البيانات الحالية ببيانات تجريبية كاملة. نكمل؟', 'Current data will be replaced with the demo dataset. Continue?'))) return
    try {
      const res = await api.call('loadDemo', { reset: true })
      toast(L(`تم تحميل بيانات تجريبية (${res.meta.counts.products} صنف)`, `Demo data loaded (${res.meta.counts.products} products)`))
      api.call('meta').then(setMeta)
      reloadSettings()
    } catch (err) { toast(err.message, 'error') }
  }

  return (
    <div className="settings-grid">
      <div className="settings-nav">
        {SECTIONS.map(s => (
          <button key={s.key} className={section === s.key ? 'active' : ''} onClick={() => setSection(s.key)}>{L(s.ar, s.en)}</button>
        ))}
      </div>

      <div className="stack">
        {section === 'general' ? (
          <Card>
            <CardHead title={L('بيانات الصيدلية', 'Pharmacy profile')} hint={L('تظهر على الإيصالات والتقارير', 'Shown on receipts and reports')} />
            <div className="card-pad">
              <div className="form-grid">
                <Field label={L('اسم الصيدلية (عربي)', 'Pharmacy name (Arabic)')}><input className="input" value={form.pharmacy_name || ''} onChange={set('pharmacy_name')} /></Field>
                <Field label={L('اسم الصيدلية (إنجليزي)', 'Pharmacy name (English)')}><input className="input" value={form.pharmacy_name_en || ''} onChange={set('pharmacy_name_en')} /></Field>
                <Field label={L('الهاتف', 'Phone')}><input className="input num" value={form.pharmacy_phone || ''} onChange={set('pharmacy_phone')} /></Field>
                <Field label={L('العنوان', 'Address')}><input className="input" value={form.pharmacy_address || ''} onChange={set('pharmacy_address')} /></Field>
                <Field label={L('العملة', 'Currency')}><input className="input" value={form.currency || ''} onChange={set('currency')} /></Field>
                <Field label={L('حد تنبيه نقص المخزون', 'Low stock alert')}><input className="input num" value={form.low_stock_alert || ''} onChange={set('low_stock_alert')} /></Field>
                <Field label={L('لغة الواجهة', 'Interface language')}>
                  <select className="select" value={form.language || 'ar'} onChange={set('language')}>
                    <option value="ar">العربية (RTL)</option>
                    <option value="en">English (LTR)</option>
                  </select>
                </Field>
              </div>
              <div className="row" style={{ marginTop: 18 }}>
                <button className="btn btn-primary" disabled={busy} onClick={save}><Icon name="save" size={16} />{L('حفظ التغييرات', 'Save changes')}</button>
                <span className="small muted">{L('التغيير يظهر فورًا في كل الشاشات', 'Applied across the app immediately')}</span>
              </div>
            </div>
          </Card>
        ) : null}

        {section === 'receipt' ? (
          <Card>
            <CardHead title={L('الإيصال والضريبة', 'Receipt & tax')} hint={L('تُطبق على كل فاتورة جديدة', 'Applied to new invoices')} />
            <div className="card-pad">
              <div className="form-grid">
                <Field label={L('نسبة الضريبة %', 'Tax rate %')}><input className="input num" value={form.tax_rate || '0'} onChange={set('tax_rate')} /></Field>
                <Field label={L('نص أسفل الإيصال', 'Receipt footer')} className="span-2"><textarea className="textarea" value={form.receipt_footer || ''} onChange={set('receipt_footer')} /></Field>
              </div>
              <div className="row" style={{ marginTop: 18 }}>
                <button className="btn btn-primary" disabled={busy} onClick={save}><Icon name="save" size={16} />{L('حفظ', 'Save')}</button>
              </div>
              <div className="divider" style={{ margin: '18px 0' }} />
              <div className="small muted">{L('معاينة الإيصال متاحة من أي فاتورة في شاشة المبيعات.', 'Preview any receipt from the sales screen.')}</div>
            </div>
          </Card>
        ) : null}

        {section === 'data' ? (
          <>
            <Card>
              <CardHead title={L('نسخة احتياطية كاملة', 'Full backup')} hint={L('ملف JSON يحتوي كل الجداول', 'JSON file with every table')} />
              <div className="card-pad stack">
                <div className="row" style={{ flexWrap: 'wrap' }}>
                  <button className="btn btn-primary" onClick={exportBackup}><Icon name="download" size={16} />{L('حفظ نسخة احتياطية', 'Save backup')}</button>
                  <button className="btn btn-ghost" onClick={importBackup}><Icon name="upload" size={16} />{L('استعادة نسخة', 'Restore backup')}</button>
                </div>
                <p className="small muted" style={{ margin: 0 }}>
                  {L('الاستعادة تتحقق من الملف أولًا في قاعدة مؤقتة، ولو فيه أي خطأ لا تُلمس البيانات الحالية.',
                    'Restore validates the file in a temporary database first — a bad file never touches your live data.')}
                </p>
              </div>
            </Card>

            <Card>
              <CardHead title={L('CSV', 'CSV')} hint={L('للأصناف والمبيعات', 'Products and sales')} />
              <div className="card-pad stack">
                <div className="row" style={{ flexWrap: 'wrap' }}>
                  <button className="btn btn-ghost" onClick={() => exportCsv('products')}><Icon name="download" size={16} />{L('تصدير الأصناف', 'Export products')}</button>
                  <button className="btn btn-ghost" onClick={() => exportCsv('sales')}><Icon name="download" size={16} />{L('تصدير المبيعات', 'Export sales')}</button>
                  <button className="btn btn-soft" onClick={importProducts}><Icon name="upload" size={16} />{L('استيراد أصناف', 'Import products')}</button>
                </div>
                <p className="small muted" style={{ margin: 0 }}>
                  {L('الاستيراد يحتاج عمود trade_name_ar وprice على الأقل. الباركود الموجود يتم تحديثه، والجديد يُضاف.',
                    'Import needs at least trade_name_ar and price. Existing barcodes update, new ones insert.')}
                </p>
              </div>
            </Card>

            <Card>
              <CardHead title={L('بيانات تجريبية', 'Demo data')} hint={L('لتجربة البرنامج قبل الاستخدام الحقيقي', 'Try the system before real use')} />
              <div className="card-pad">
                <button className="btn btn-amber" onClick={loadDemo}><Icon name="refresh" size={16} />{L('تحميل بيانات تجريبية', 'Load demo data')}</button>
                <p className="small muted" style={{ marginBottom: 0 }}>
                  {L('يستبدل كل البيانات الحالية بـ ٢٨ صنفًا وفواتير ٢٤ يومًا. خذ نسخة احتياطية أولًا.',
                    'Replaces all data with 28 products and 24 days of invoices. Back up first.')}
                </p>
              </div>
            </Card>
          </>
        ) : null}

        {section === 'about' ? (
          <Card>
            <CardHead title={L('عن البرنامج', 'About')} />
            <div className="card-pad">
              <dl className="kv">
                <dt>{L('الإصدار', 'Version')}</dt><dd>{meta?.version || '1.0.0'}</dd>
                <dt>{L('قاعدة البيانات', 'Database')}</dt><dd className="mono small" style={{ direction: 'ltr', textAlign: 'start' }}>{meta?.dbFile || '—'}</dd>
                <dt>{L('SQLite', 'SQLite')}</dt><dd>{meta?.sqlite || '—'}</dd>
                <dt>{L('إصدار المخطط', 'Schema version')}</dt><dd>{meta?.schemaVersion ?? '—'}</dd>
                <dt>{L('عدد الأصناف', 'Products')}</dt><dd>{meta?.counts?.products ?? '—'}</dd>
                <dt>{L('عدد الفواتير', 'Sales')}</dt><dd>{meta?.counts?.sales ?? '—'}</dd>
                <dt>{L('بنود المبيعات', 'Sale lines')}</dt><dd>{meta?.counts?.saleItems ?? '—'}</dd>
                <dt>{L('الدفعات', 'Batches')}</dt><dd>{meta?.counts?.batches ?? '—'}</dd>
              </dl>
              <div className="divider" style={{ margin: '16px 0' }} />
              <div className="row" style={{ flexWrap: 'wrap' }}>
                <Chip tone="ok">Electron {meta?.electron || ''}</Chip>
                <Chip>React + Vite</Chip>
                <Chip>better-sqlite3</Chip>
                <Chip tone="info">{L('يعمل دون إنترنت', 'Offline first')}</Chip>
              </div>
            </div>
          </Card>
        ) : null}
      </div>

      {importResult ? (
        <Modal title={L('نتيجة استيراد الأصناف', 'Product import result')} onClose={() => setImportResult(null)} width="narrow"
          footer={<button className="btn btn-primary" onClick={() => setImportResult(null)}>{L('تم', 'Done')}</button>}>
          <div className="row" style={{ gap: 14 }}>
            <Chip tone="ok">{importResult.inserted} {L('جديد', 'new')}</Chip>
            <Chip tone="info">{importResult.updated} {L('محدّث', 'updated')}</Chip>
            {importResult.skipped ? <Chip tone="warn">{importResult.skipped} {L('متخطى', 'skipped')}</Chip> : null}
          </div>
          {importResult.errors?.length ? (
            <div className="small muted" style={{ maxHeight: 160, overflowY: 'auto' }}>
              {importResult.errors.slice(0, 20).map((e, i) => <div key={i}>{e}</div>)}
            </div>
          ) : <Empty icon="check" title={L('لا أخطاء', 'No errors')} />}
        </Modal>
      ) : null}
    </div>
  )
}
