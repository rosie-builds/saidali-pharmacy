import React, { useCallback, useEffect, useState } from 'react'
import { Card, Chip, Empty, Field, Icon, Modal, api, shortDate, useUI } from '../ui.jsx'

export default function Suppliers () {
  const { L, money, toast } = useUI()
  const [rows, setRows] = useState([])
  const [form, setForm] = useState(null)
  const [ledger, setLedger] = useState(null)
  const [pay, setPay] = useState(null)

  const load = useCallback(async () => {
    try { setRows(await api.call('supplierBalances')) } catch (err) { toast(err.message, 'error') }
  }, [toast])

  useEffect(() => { load() }, [load])

  const totalDue = rows.reduce((a, r) => a + Math.max(0, r.balance), 0)

  const openLedger = async (id) => {
    try { setLedger(await api.call('supplierLedger', id)) } catch (err) { toast(err.message, 'error') }
  }

  const save = async () => {
    try {
      await api.call('saveSupplier', form)
      toast(L('تم حفظ المورد', 'Supplier saved'))
      setForm(null)
      load()
    } catch (err) { toast(err.message, 'error') }
  }

  const submitPay = async () => {
    try {
      await api.call('paySupplier', { supplier_id: pay.supplier.id, amount: Number(pay.amount), note: pay.note })
      toast(L('تم تسجيل السداد', 'Payment recorded'))
      setPay(null)
      load()
    } catch (err) { toast(err.message, 'error') }
  }

  return (
    <>
      <div className="grid grid-3">
        <div className="card stat">
          <div className="stat-icon"><Icon name="users" size={17} /></div>
          <div className="stat-label">{L('عدد الموردين', 'Suppliers')}</div>
          <div className="stat-value">{rows.length}</div>
        </div>
        <div className="card stat amber">
          <div className="stat-icon"><Icon name="wallet" size={17} /></div>
          <div className="stat-label">{L('إجمالي المستحق للموردين', 'Total payable')}</div>
          <div className="stat-value">{money(totalDue)}</div>
        </div>
        <div className="card stat blue">
          <div className="stat-icon"><Icon name="truck" size={17} /></div>
          <div className="stat-label">{L('فواتير الشراء', 'Purchase invoices')}</div>
          <div className="stat-value">{rows.reduce((a, r) => a + r.invoices, 0)}</div>
        </div>
      </div>

      <Card>
        <div className="card-head">
          <h3>{L('حسابات الموردين', 'Supplier accounts')}</h3>
          <div className="spacer" />
          <button className="btn btn-primary" onClick={() => setForm({ name: '', phone: '', address: '', notes: '', opening_balance: '' })}>
            <Icon name="plus" size={16} />{L('مورد جديد', 'New supplier')}
          </button>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead><tr>
              <th>{L('المورد', 'Supplier')}</th>
              <th>{L('الهاتف', 'Phone')}</th>
              <th className="center">{L('الفواتير', 'Invoices')}</th>
              <th className="right">{L('المشتريات', 'Purchases')}</th>
              <th className="right">{L('المدفوع', 'Paid')}</th>
              <th className="right">{L('الرصيد', 'Balance')}</th>
              <th />
            </tr></thead>
            <tbody>
              {rows.map(s => (
                <tr key={s.id} className="row-click" onClick={() => openLedger(s.id)}>
                  <td>
                    <div className="strong">{s.name}</div>
                    <div className="tiny muted">{s.address || '—'}</div>
                  </td>
                  <td className="num muted">{s.phone || '—'}</td>
                  <td className="center num">{s.invoices}</td>
                  <td className="num right">{money(s.purchases_total)}</td>
                  <td className="num right">{money(s.purchases_paid + s.payments_total)}</td>
                  <td className="num right">
                    {Math.abs(s.balance) < 0.01 ? <Chip tone="ok">{L('مُصفّى', 'settled')}</Chip>
                      : s.balance > 0 ? <Chip tone="warn">{money(s.balance)}</Chip>
                        : <Chip tone="info">{money(Math.abs(s.balance))} {L('دفعة مقدمة', 'advance')}</Chip>}
                  </td>
                  <td>
                    <div className="actions">
                      <button className="btn btn-ghost btn-sm" onClick={(e) => { e.stopPropagation(); setPay({ supplier: s, amount: String(Math.max(0, s.balance)), note: '' }) }}>{L('سداد', 'Pay')}</button>
                      <button className="btn btn-ghost btn-sm" onClick={(e) => { e.stopPropagation(); setForm(s) }}><Icon name="edit" size={14} /></button>
                    </div>
                  </td>
                </tr>
              ))}
              {rows.length === 0 ? <tr><td colSpan={7}><Empty icon="users" title={L('لا موردين', 'No suppliers')} text={L('أضف موردًا لتسجيل فواتير الشراء', 'Add one to record purchases')} /></td></tr> : null}
            </tbody>
          </table>
        </div>
      </Card>

      {form ? (
        <Modal title={form.id ? L('تعديل مورد', 'Edit supplier') : L('مورد جديد', 'New supplier')} onClose={() => setForm(null)} width="narrow"
          footer={<><button className="btn btn-ghost" onClick={() => setForm(null)}>{L('إلغاء', 'Cancel')}</button>
            <button className="btn btn-primary" onClick={save}><Icon name="save" size={16} />{L('حفظ', 'Save')}</button></>}>
          <Field label={L('اسم المورد', 'Supplier name')}><input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoFocus /></Field>
          <div className="form-grid">
            <Field label={L('الهاتف', 'Phone')}><input className="input num" value={form.phone || ''} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
            <Field label={L('رصيد افتتاحي', 'Opening balance')}><input className="input num" value={form.opening_balance || ''} onChange={(e) => setForm({ ...form, opening_balance: e.target.value })} /></Field>
          </div>
          <Field label={L('العنوان', 'Address')}><input className="input" value={form.address || ''} onChange={(e) => setForm({ ...form, address: e.target.value })} /></Field>
          <Field label={L('ملاحظات', 'Notes')}><input className="input" value={form.notes || ''} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
        </Modal>
      ) : null}

      {pay ? (
        <Modal title={L('سداد للمورد', 'Pay supplier')} onClose={() => setPay(null)} width="narrow"
          footer={<><button className="btn btn-ghost" onClick={() => setPay(null)}>{L('إلغاء', 'Cancel')}</button>
            <button className="btn btn-primary" onClick={submitPay}>{L('تسجيل', 'Record')}</button></>}>
          <div className="small muted">{pay.supplier.name} · {L('الرصيد', 'balance')} {money(pay.supplier.balance)}</div>
          <Field label={L('المبلغ', 'Amount')}><input className="input num" value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value.replace(/[^\d.]/g, '') })} autoFocus /></Field>
          <Field label={L('ملاحظة', 'Note')}><input className="input" value={pay.note} onChange={(e) => setPay({ ...pay, note: e.target.value })} /></Field>
        </Modal>
      ) : null}

      {ledger ? (
        <Modal title={`${L('كشف حساب', 'Ledger')} — ${ledger.supplier.name}`} onClose={() => setLedger(null)} width="wide"
          footer={<button className="btn btn-ghost" onClick={() => setLedger(null)}>{L('إغلاق', 'Close')}</button>}>
          <div className="table-wrap" style={{ border: '1px solid var(--line)', borderRadius: 12 }}>
            <table className="table">
              <thead><tr><th>{L('التاريخ', 'Date')}</th><th>{L('البيان', 'Description')}</th><th className="right">{L('مدين', 'Debit')}</th><th className="right">{L('دائن', 'Credit')}</th><th className="right">{L('الرصيد', 'Balance')}</th></tr></thead>
              <tbody>
                {ledger.rows.map((r, i) => (
                  <tr key={i}>
                    <td className="num small">{shortDate(r.date)}</td>
                    <td>{r.ref}</td>
                    <td className="num right">{r.debit ? money(r.debit) : '—'}</td>
                    <td className="num right">{r.credit ? money(r.credit) : '—'}</td>
                    <td className="num right strong">{money(r.balance)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="between" style={{ background: 'var(--brand-soft)', padding: '12px 16px', borderRadius: 12 }}>
            <span>{L('الرصيد الحالي', 'Current balance')}</span>
            <b style={{ fontFamily: 'var(--font-display)', fontSize: 20 }}>{money(ledger.balance)}</b>
          </div>
        </Modal>
      ) : null}
    </>
  )
}
