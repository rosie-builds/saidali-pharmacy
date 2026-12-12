import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { UI, Icon, api, money } from './ui.jsx'
import Dashboard from './pages/Dashboard.jsx'
import POS from './pages/POS.jsx'
import Products from './pages/Products.jsx'
import Purchases from './pages/Purchases.jsx'
import Suppliers from './pages/Suppliers.jsx'
import Inventory from './pages/Inventory.jsx'
import Sales from './pages/Sales.jsx'
import Reports from './pages/Reports.jsx'
import Settings from './pages/Settings.jsx'

const ROUTES = [
  { key: 'dashboard', icon: 'dashboard', ar: 'لوحة التحكم', en: 'Dashboard', subAr: 'نظرة سريعة على حركة الصيدلية اليوم', subEn: "Today's pharmacy activity at a glance" },
  { key: 'pos', icon: 'cart', ar: 'نقطة البيع', en: 'Point of sale', subAr: 'بيع سريع بالباركود أو البحث', subEn: 'Fast checkout by barcode or search' },
  { key: 'products', icon: 'pill', ar: 'الأدوية والمنتجات', en: 'Products', subAr: 'الأصناف، الأسعار، والدفعات', subEn: 'Items, prices and batches' },
  { key: 'purchases', icon: 'truck', ar: 'المشتريات', en: 'Purchases', subAr: 'فواتير الشراء وإدخال المخزون', subEn: 'Purchase invoices and stock intake' },
  { key: 'suppliers', icon: 'users', ar: 'الموردون', en: 'Suppliers', subAr: 'الأرصدة وكشف الحساب', subEn: 'Balances and ledger' },
  { key: 'inventory', icon: 'layers', ar: 'المخزون والصلاحية', en: 'Stock & expiry', subAr: 'قرب الانتهاء، المنتهي، والجرد', subEn: 'Near expiry, expired and adjustments' },
  { key: 'sales', icon: 'receipt', ar: 'المبيعات والمرتجعات', en: 'Sales & returns', subAr: 'الفواتير، الإيصالات، والمرتجعات', subEn: 'Invoices, receipts and returns' },
  { key: 'reports', icon: 'chart', ar: 'التقارير', en: 'Reports', subAr: 'الأرباح، الأصناف الأكثر بيعًا، والخسائر', subEn: 'Profit, top sellers and losses' },
  { key: 'settings', icon: 'settings', ar: 'الإعدادات', en: 'Settings', subAr: 'بيانات الصيدلية، النسخ الاحتياطي، واللغة', subEn: 'Pharmacy details, backup and language' }
]

const routeFromHash = () => {
  const key = (window.location.hash || '').replace('#', '')
  return ROUTES.some(r => r.key === key) ? key : 'dashboard'
}

export default function App () {
  const [route, setRoute] = useState(routeFromHash)
  const [settings, setSettings] = useState(null)
  const [bootError, setBootError] = useState('')
  const [toasts, setToasts] = useState([])
  const [badges, setBadges] = useState({ low: 0, expiring: 0 })
  const lang = (settings && settings.language) === 'en' ? 'en' : 'ar'
  const dir = lang === 'ar' ? 'rtl' : 'ltr'

  const toast = useCallback((message, tone = 'ok') => {
    const id = Math.random().toString(36).slice(2)
    setToasts(list => [...list, { id, message, tone }])
    setTimeout(() => setToasts(list => list.filter(t => t.id !== id)), 3800)
  }, [])

  const go = useCallback((key) => {
    setRoute(key)
    window.location.hash = key
  }, [])

  const loadSettings = useCallback(async () => {
    try {
      const s = await api.call('getSettings')
      setSettings(s)
    } catch (err) {
      setBootError(err.message || String(err))
    }
  }, [])

  const loadBadges = useCallback(async () => {
    try {
      const data = await api.call('dashboard')
      setBadges({ low: data.counts.low, expiring: data.counts.expiring, expired: data.counts.expired })
    } catch (err) { /* dashboard is best effort */ }
  }, [])

  useEffect(() => { loadSettings(); loadBadges() }, [loadSettings, loadBadges])
  useEffect(() => {
    const onHash = () => setRoute(routeFromHash())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])
  useEffect(() => {
    document.documentElement.lang = lang
    document.documentElement.dir = dir
  }, [lang, dir])
  useEffect(() => {
    window.__shot = { go: (key) => go(key), route: () => route }
  }, [go, route])

  const ctx = useMemo(() => ({
    lang,
    dir,
    L: (ar, en) => (lang === 'ar' ? ar : en),
    settings: settings || {},
    currency: (settings && settings.currency) || 'ج.م',
    money: (n) => money(n, (settings && settings.currency) || 'ج.م'),
    toast,
    go,
    reloadSettings: loadSettings,
    refreshBadges: loadBadges
  }), [lang, dir, settings, toast, go, loadSettings, loadBadges])

  const current = ROUTES.find(r => r.key === route) || ROUTES[0]
  const L = ctx.L

  const pages = {
    dashboard: <Dashboard />,
    pos: <POS />,
    products: <Products />,
    purchases: <Purchases />,
    suppliers: <Suppliers />,
    inventory: <Inventory />,
    sales: <Sales />,
    reports: <Reports />,
    settings: <Settings />
  }

  const navGroups = [
    { label: L('العمل اليومي', 'Daily work'), keys: ['dashboard', 'pos', 'sales'] },
    { label: L('المخزون', 'Inventory'), keys: ['products', 'purchases', 'suppliers', 'inventory'] },
    { label: L('الإدارة', 'Management'), keys: ['reports', 'settings'] }
  ]

  const badgeFor = (key) => {
    if (key === 'inventory' && (badges.low + badges.expiring)) return badges.low + badges.expiring
    return null
  }

  if (bootError) {
    return (
      <div style={{ padding: 40, fontFamily: 'var(--font-display)' }}>
        <h2>تعذّر تشغيل قاعدة البيانات</h2>
        <p className="muted">{bootError}</p>
      </div>
    )
  }

  return (
    <UI.Provider value={ctx}>
      <div className="app" dir={dir}>
        <aside className="sidebar">
          <div className="brand">
            <div className="brand-mark">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round">
                <rect x="3.2" y="9.4" width="17.6" height="5.2" rx="2.6" transform="rotate(-38 12 12)" />
                <path d="M9.1 9.9l5.8 4.2" />
              </svg>
            </div>
            <div>
              <div className="brand-name">{L('صيدلي', 'Saidali')}</div>
              <div className="brand-sub">{L('نظام إدارة الصيدلية', 'Pharmacy management')}</div>
            </div>
          </div>

          <nav className="nav">
            {navGroups.map(group => (
              <React.Fragment key={group.label}>
                <div className="nav-label">{group.label}</div>
                {group.keys.map(key => {
                  const r = ROUTES.find(x => x.key === key)
                  const badge = badgeFor(key)
                  return (
                    <button key={key} className={`nav-item ${route === key ? 'active' : ''}`} onClick={() => go(key)}>
                      <Icon name={r.icon} size={18} />
                      <span>{L(r.ar, r.en)}</span>
                      {badge ? <span className="count">{badge}</span> : null}
                    </button>
                  )
                })}
              </React.Fragment>
            ))}
          </nav>

          <div className="sidebar-foot">
            <div className="foot-card">
              <b>{settings?.pharmacy_name || L('صيدليتي', 'My pharmacy')}</b>
              <div style={{ marginTop: 4 }}>{L('قاعدة البيانات محلية ومشفّرة بالنسخ', 'Local database with backups')}</div>
              <div style={{ marginTop: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ width: 6, height: 6, borderRadius: 99, background: '#4be0a9' }} />
                <span>{L('يعمل دون إنترنت', 'Works offline')}</span>
              </div>
            </div>
          </div>
        </aside>

        <main className="main">
          <header className="topbar">
            <div>
              <h1>{L(current.ar, current.en)}</h1>
              <div className="sub">{L(current.subAr, current.subEn)}</div>
            </div>
            <div className="topbar-actions">
              <div className="date-chip">
                <Icon name="clock" size={15} />
                {new Date().toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
              </div>
              {route !== 'pos' ? (
                <button className="btn btn-primary" onClick={() => go('pos')}>
                  <Icon name="cart" size={17} />
                  {L('بيع جديد', 'New sale')}
                </button>
              ) : null}
            </div>
          </header>

          <div className="page">{pages[route]}</div>
        </main>

        <div className="toasts">
          {toasts.map(t => (
            <div key={t.id} className={`toast ${t.tone}`}>
              <Icon name={t.tone === 'error' ? 'alert' : 'check'} size={16} />
              <span>{t.message}</span>
            </div>
          ))}
        </div>
      </div>
    </UI.Provider>
  )
}
