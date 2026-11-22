import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Boxes, ChartNoAxesCombined, ClipboardList, ExternalLink, FileText, LayoutDashboard, Menu, Package, Shield, Sparkles, X } from 'lucide-react'
import { sections } from './adminContent'
import './admin.css'
import { useAdminAuth } from './adminAuth'

const icons = [LayoutDashboard, Package, Boxes, ClipboardList, ChartNoAxesCombined, Sparkles, FileText, Shield]

export default function AdminLayout() {
  const auth = useAdminAuth()
  const navigate = useNavigate()
  const [logoutError, setLogoutError] = useState(false)
  const [loggingOut, setLoggingOut] = useState(false)
  const { pathname } = useLocation()
  const en = pathname.startsWith('/en/')
  const base = en ? '/en/admin' : '/admin'
  const suffix = pathname.slice(base.length).replace(/^\//, '')
  const current = sections.find(s => s.path === suffix || (s.path === 'products' && suffix.startsWith('products/')) || (s.path === 'orders' && suffix.startsWith('orders/')))
  const [open, setOpen] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const title = en ? current?.en ?? 'Section not found' : current?.ar ?? 'القسم غير موجود'
  const store = en ? '/en' : '/'

  useEffect(() => {
    document.documentElement.lang = en ? 'en' : 'ar'
    document.documentElement.dir = en ? 'ltr' : 'rtl'
    document.title = `${title} — THETIA Admin`
  }, [en, title])
  useEffect(() => { setOpen(false) }, [pathname])
  useEffect(() => {
    const node = dialog.current
    if (!node) return
    if (open && !node.open) node.showModal()
    if (!open && node.open) node.close()
    if (!open) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = previous }
  }, [open])

  const links = <>{sections.map((section, i) => {
    const Icon = icons[i]
    return <NavLink key={section.key} to={section.path ? `${base}/${section.path}` : base} end className={({ isActive }) => `admin-nav-link${isActive ? ' active' : ''}`} onClick={() => setOpen(false)}><Icon size={19} strokeWidth={1.8} /><span>{en ? section.en : section.ar}</span></NavLink>
  })}<Link className="admin-nav-link admin-store-link" to={store} onClick={() => setOpen(false)}><ExternalLink size={19} strokeWidth={1.8} /><span>{en ? 'Visit store' : 'زيارة المتجر'}</span></Link></>

  return <div className="admin-shell" dir={en ? 'ltr' : 'rtl'} lang={en ? 'en' : 'ar'}>
    <a className="admin-skip" href="#admin-main">{en ? 'Skip to content' : 'انتقل إلى المحتوى'}</a>
    <aside className="admin-sidebar"><Link className="admin-brand" to={base}><strong>THETIA</strong><span>{en ? 'ADMIN PANEL' : 'لوحة الإدارة'}</span></Link><nav aria-label={en ? 'Admin navigation' : 'تنقل الإدارة'}>{links}</nav></aside>
    <div className="admin-workspace"><header className="admin-topbar"><button ref={trigger} className="admin-menu-button" type="button" aria-label={en ? 'Open admin menu' : 'فتح قائمة الإدارة'} aria-expanded={open} onClick={() => setOpen(true)}><Menu size={22} /></button><div className="admin-heading"><span className="admin-breadcrumb">{en ? 'Admin' : 'الإدارة'} <span aria-hidden="true">/</span> {title}</span><h1>{title}</h1></div><div className="admin-top-actions"><span className="admin-preview">{en ? 'Preview' : 'معاينة تجريبية'}</span><Link className="admin-lang" to={`${en ? '/admin' : '/en/admin'}${suffix ? `/${suffix}` : ''}`} lang={en ? 'ar' : 'en'}>{en ? 'العربية' : 'English'}</Link><Link className="admin-top-store" to={store}><ExternalLink size={16} />{en ? 'Store' : 'المتجر'}</Link><span className="admin-user-name">{auth.user?.name}</span><button type="button" className="admin-logout" disabled={loggingOut} onClick={async () => { setLoggingOut(true); setLogoutError(false); try { await auth.logout(); navigate(`${base}/login`, { replace: true }) } catch { setLogoutError(true) } finally { setLoggingOut(false) } }}>{en ? 'Sign out' : 'تسجيل الخروج'}</button></div></header>{logoutError && <p className="admin-logout-error" role="alert">{en ? 'Sign out failed. Check the server and try again.' : 'تعذّر تسجيل الخروج. تحقق من الخادم وحاول مجددًا.'}</p>}<main id="admin-main" tabIndex={-1}><Outlet /></main></div>
    <dialog ref={dialog} className="admin-dialog" aria-label={en ? 'Admin navigation' : 'تنقل الإدارة'} onClose={() => { setOpen(false); trigger.current?.focus() }} onClick={e => { if (e.target === dialog.current) setOpen(false) }}><div className="admin-dialog-head"><strong>THETIA</strong><button type="button" aria-label={en ? 'Close menu' : 'إغلاق القائمة'} onClick={() => setOpen(false)}><X size={22} /></button></div><nav aria-label={en ? 'Admin navigation' : 'تنقل الإدارة'}>{links}</nav></dialog>
  </div>
}
