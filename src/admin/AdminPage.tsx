import { Link } from 'react-router-dom'
import { sections, type Section } from './adminContent'

export default function AdminPage({ section }: { section: Section }) {
  const en = location.pathname.startsWith('/en/')
  const base = en ? '/en/admin' : '/admin'
  if (section === 'missing') return <section className="admin-panel" aria-labelledby="admin-page-title"><span className="admin-kicker">404</span><h2 id="admin-page-title" tabIndex={-1}>{en ? 'Section not found' : 'القسم غير موجود'}</h2><p>{en ? 'This admin address does not exist.' : 'هذا المسار غير موجود ضمن لوحة الإدارة.'}</p><Link className="admin-primary" to={base}>{en ? 'Back to overview' : 'العودة إلى النظرة العامة'}</Link></section>
  const item = sections.find(s => s.key === section)!
  if (section === 'overview') return <section className="admin-panel" aria-labelledby="admin-page-title"><span className="admin-kicker">THETIA / ADMIN</span><h2 id="admin-page-title" tabIndex={-1}>{en ? item.descriptionEn : item.descriptionAr}</h2><p>{en ? 'Manage products, inventory, and local demo orders.' : 'إدارة المنتجات والمخزون والطلبات التجريبية المحلية.'}</p><nav className="admin-quick" aria-label={en ? 'Quick access' : 'وصول سريع'}>{sections.slice(1, 5).map(s => <Link key={s.key} to={`${base}/${s.path}`}><span>{en ? s.en : s.ar}</span><span aria-hidden="true">←</span></Link>)}</nav></section>
  return <section className="admin-panel" aria-labelledby="admin-page-title"><span className="admin-kicker">{en ? 'COMING NEXT' : 'قريبًا'}</span><h2 id="admin-page-title" tabIndex={-1}>{en ? item.en : item.ar}</h2><p>{en ? item.descriptionEn : item.descriptionAr}</p><div className="admin-pending">{en ? 'This section will be built in the next phase.' : 'سيُنفّذ في المرحلة التالية.'}</div></section>
}
