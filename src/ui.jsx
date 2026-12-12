import React, { createContext, useContext } from 'react'

export const UI = createContext(null)
export const useUI = () => useContext(UI)

const PATHS = {
  dashboard: 'M4 13h6V4H4v9Zm0 7h6v-5H4v5Zm10 0h6v-9h-6v9Zm0-16v5h6V4h-6Z',
  cart: 'M3 4h2l2.4 11.2a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.6L21 8H6M9 20.5a1 1 0 1 0 0-2 1 1 0 0 0 0 2Zm9 0a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z',
  box: 'M12 3 3 7.5v9L12 21l9-4.5v-9L12 3Zm0 0v18M3 7.5l9 4.5 9-4.5',
  truck: 'M3 6h10v9H3V6Zm10 3h4l4 4v2h-8V9ZM7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm10 0a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z',
  users: 'M16 20v-1.5a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4V20M9.5 10.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM21 20v-1.5a4 4 0 0 0-3-3.9M16.5 3.6a3.5 3.5 0 0 1 0 6.8',
  layers: 'M12 3 3 8l9 5 9-5-9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5',
  chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  settings: 'M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm8.4-2.1.1-1.4-.1-1.4 1.7-1.3-1.7-3-2 .8a7.6 7.6 0 0 0-2.4-1.4L15.6 3h-3.5l-.4 2.1a7.6 7.6 0 0 0-2.4 1.4l-2-.8-1.7 3 1.7 1.3-.1 1.4.1 1.4L5.6 17l1.7 3 2-.8a7.6 7.6 0 0 0 2.4 1.4l.4 2.1h3.5l.4-2.1a7.6 7.6 0 0 0 2.4-1.4l2 .8 1.7-3-1.7-1.3Z',
  search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm10 2-4.35-4.35',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6',
  edit: 'M4 20h4l10-10-4-4L4 16v4Zm10-14 4 4',
  print: 'M6 9V3h12v6M6 18H4v-7h16v7h-2M8 14h8v7H8v-7Z',
  download: 'M12 3v12m0 0 4-4m-4 4-4-4M4 19h16',
  upload: 'M12 21V9m0 0 4 4m-4-4-4 4M4 5h16',
  alert: 'M12 3 2 20h20L12 3Zm0 6v5m0 3v.5',
  check: 'M4 12.5 9 18 20 6',
  x: 'M6 6l12 12M18 6 6 18',
  receipt: 'M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2V3Zm3 5h8M8 12h8M8 16h5',
  barcode: 'M4 6v12M7 6v12M10 6v8M13 6v12M16 6v8M20 6v12',
  pill: 'M10.5 3.5a4.95 4.95 0 0 0-7 7l7 7a4.95 4.95 0 0 0 7-7l-7-7Zm-3.5 10.5 7-7',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-13v5l3 2',
  arrow: 'M5 12h14M13 6l6 6-6 6',
  filter: 'M3 5h18l-7 8v6l-4 2v-8L3 5Z',
  wallet: 'M3 7h15a3 3 0 0 1 3 3v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Zm0 0V6a2 2 0 0 1 2-2h11M17 13.5h.5',
  refresh: 'M20 11a8 8 0 1 0-2.3 5.7M20 5v6h-6',
  save: 'M5 3h11l3 3v15H5V3Zm3 0v6h8V3M8 15h8'
}

export function Icon ({ name, size = 18, stroke = 1.7, className = '' }) {
  const d = PATHS[name] || PATHS.box
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  )
}

export function Card ({ children, className = '', pad = false, ...rest }) {
  return <div className={`card ${pad ? 'card-pad' : ''} ${className}`} {...rest}>{children}</div>
}

export function CardHead ({ title, hint, children }) {
  return (
    <div className="card-head">
      <div>
        <h3>{title}</h3>
        {hint ? <div className="hint">{hint}</div> : null}
      </div>
      <div className="spacer" />
      {children}
    </div>
  )
}

export function Modal ({ title, onClose, children, footer, width = '', icon = null }) {
  return (
    <div className="overlay" onMouseDown={(e) => { if (e.target === e.currentTarget && onClose) onClose() }}>
      <div className={`modal ${width}`} role="dialog" aria-modal="true">
        <div className="modal-head">
          {icon ? <span className="stat-icon" style={{ position: 'static' }}><Icon name={icon} size={17} /></span> : null}
          <h3>{title}</h3>
          {onClose ? <button className="btn btn-ghost btn-icon close" onClick={onClose} aria-label="close"><Icon name="x" size={16} /></button> : null}
        </div>
        <div className="modal-body">{children}</div>
        {footer ? <div className="modal-foot">{footer}</div> : null}
      </div>
    </div>
  )
}

export function Field ({ label, children, className = '' }) {
  return (
    <div className={`field ${className}`}>
      {label ? <label>{label}</label> : null}
      {children}
    </div>
  )
}

export function Chip ({ tone = '', children, dot = false }) {
  return <span className={`chip ${tone} ${dot ? 'dot' : ''}`}>{children}</span>
}

export function Stat ({ label, value, unit, foot, icon, tone = '' }) {
  return (
    <div className={`card stat ${tone}`}>
      <div className="stat-icon"><Icon name={icon} size={17} /></div>
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}{unit ? <small>{unit}</small> : null}</div>
      {foot ? <div className="stat-foot">{foot}</div> : null}
    </div>
  )
}

export function Empty ({ icon = 'box', title, text, action }) {
  return (
    <div className="empty">
      <Icon name={icon} size={30} />
      <b>{title}</b>
      {text ? <span className="small">{text}</span> : null}
      {action}
    </div>
  )
}

export function Tabs ({ value, onChange, items }) {
  return (
    <div className="pill-tabs">
      {items.map(it => (
        <button key={it.value} className={value === it.value ? 'active' : ''} onClick={() => onChange(it.value)}>
          {it.label}
        </button>
      ))}
    </div>
  )
}

export function money (n, currency = 'ج.م') {
  const v = Number(n) || 0
  const s = v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  return `${s} ${currency}`
}

export function num (n) {
  return (Number(n) || 0).toLocaleString('en-US')
}

export function shortDate (iso) {
  if (!iso) return '—'
  const d = String(iso).slice(0, 10).split('-')
  return d.length === 3 ? `${d[2]}/${d[1]}/${d[0]}` : iso
}

export function dateTime (iso) {
  if (!iso) return '—'
  const s = String(iso)
  const date = shortDate(s)
  const time = s.length > 10 ? s.slice(11, 16) : ''
  return time ? `${date} · ${time}` : date
}

export function todayISO () {
  const d = new Date()
  const p = (x) => String(x).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export function addDaysISO (iso, days) {
  const d = new Date(iso + 'T12:00:00')
  d.setDate(d.getDate() + days)
  const p = (x) => String(x).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export const api = {
  call: async (method, payload) => {
    const res = await window.saidali.call(method, payload)
    if (!res || res.ok !== true) throw new Error((res && res.error) || 'تعذّر تنفيذ الطلب')
    return res.data
  }
}
