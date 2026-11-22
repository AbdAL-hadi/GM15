import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { kinds, kindEn } from '../thetia/catalog'
import { adminList, adminWrite, CatalogApiError, catalogSource, fromApi } from '../thetia/catalogApi'
import { adminCatalogStore, publicCatalogStore } from '../thetia/apiCatalogStore'
import { photoUrl, setProductStatus, useProducts, type ManagedProduct, type ProductStatus } from '../thetia/catalogStore'
import AdminCatalogTransfer from './AdminCatalogTransfer'

const labels = { published: ['منشور', 'Published'], draft: ['مسودة', 'Draft'], archived: ['مؤرشف', 'Archived'] } as const
const pageSize = 8

export default function AdminProducts() {
  const en = useLocation().pathname.startsWith('/en/')
  const base = en ? '/en/admin/products' : '/admin/products'
  const localRows = useProducts()
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState('all')
  const [status, setStatus] = useState('all')
  const [sort, setSort] = useState('name')
  const [page, setPage] = useState(1)
  const [apiRows, setApiRows] = useState<ManagedProduct[]>([])
  const [apiTotal, setApiTotal] = useState(0)
  const [loading, setLoading] = useState(catalogSource === 'api')
  const [loadError, setLoadError] = useState('')
  const [version, setVersion] = useState(0)
  const [confirm, setConfirm] = useState<ManagedProduct | null>(null)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const opener = useRef<HTMLButtonElement>(null)
  const reset = () => { setQuery(''); setKind('all'); setStatus('all'); setSort('name'); setPage(1) }
  useEffect(() => { setPage(1) }, [query, kind, status, sort])
  useEffect(() => {
    if (catalogSource !== 'api') return
    let active = true
    const params = new URLSearchParams({ page: String(page), limit: String(pageSize), sort: sort === 'modified' ? 'updated' : 'nameEn' })
    if (query.trim()) params.set('search', query.trim())
    if (kind !== 'all') params.set('kind', kind)
    if (status !== 'all') params.set('status', status)
    adminList(`?${params}`).then(result => { if (active) { setApiRows(result.items.map(row => fromApi(row, true))); setApiTotal(result.total); setLoading(false); setLoadError('') } }).catch(error => { if (active) { setLoading(false); setLoadError(error instanceof CatalogApiError && error.status === 401 ? (en ? 'Admin session expired. Sign in again.' : 'انتهت جلسة الإدارة. سجّل الدخول من جديد.') : (en ? 'Could not load products. Retry.' : 'تعذّر تحميل المنتجات. أعد المحاولة.')) } })
    return () => { active = false }
  }, [page, query, kind, status, sort, version, en])
  useEffect(() => { if (confirm && !dialog.current?.open) dialog.current?.showModal(); if (!confirm && dialog.current?.open) dialog.current.close() }, [confirm])
  const filtered = catalogSource === 'api' ? apiRows : localRows.filter(x => (kind === 'all' || x.kind === kind) && (status === 'all' || x.status === status) && `${x.name} ${x.nameEn} ${x.slug}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())).sort((a, b) => sort === 'modified' ? (b.updatedAt ?? '').localeCompare(a.updatedAt ?? '') || a.nameEn.localeCompare(b.nameEn) : a.nameEn.localeCompare(b.nameEn))
  const total = catalogSource === 'api' ? apiTotal : filtered.length
  const pages = Math.max(1, Math.ceil(total / pageSize))
  const visible = catalogSource === 'api' ? filtered : filtered.slice((Math.min(page, pages) - 1) * pageSize, Math.min(page, pages) * pageSize)
  const archive = async () => {
    if (!confirm || busy) return
    setBusy(true); setMessage('')
    try {
      if (catalogSource === 'api') {
        const action = confirm.status === 'archived' ? 'restore' : 'archive'
        const row = await adminWrite(`/admin/products/${encodeURIComponent(confirm.id || confirm.slug)}/${action}`, 'POST', { revision: confirm.revision })
        adminCatalogStore.upsert(row)
        await publicCatalogStore.refresh()
        setVersion(n => n + 1)
      } else {
        const issue = setProductStatus(confirm.slug, confirm.status === 'archived' ? 'draft' : 'archived')
        if (issue) throw new Error(issue)
      }
      setConfirm(null)
      setMessage(en ? 'Product status updated.' : 'تم تحديث حالة المنتج.')
    } catch (error) { setMessage(error instanceof Error && error.message === 'conflict' ? (en ? 'Product changed on the server. Refresh and review.' : 'تغيّر المنتج على الخادم. حدّث القائمة وراجعه.') : (en ? 'Could not save this change.' : 'تعذر حفظ التغيير.')) }
    finally { setBusy(false) }
  }
  return <section className="admin-products" aria-labelledby="admin-products-title"><div className="admin-products-head"><div><h2 id="admin-products-title">{en ? 'Products' : 'المنتجات'}</h2><p>{en ? `${total} results` : `${total} نتيجة`}</p></div><Link className="admin-primary" to={`${base}/new`}>{en ? 'Add product' : 'إضافة منتج'}</Link></div>
    {catalogSource === 'api' && <p className="admin-form-note">{en ? 'Shared products are read from the server. Inventory, orders and local images remain browser-only.' : 'تُقرأ المنتجات المشتركة من الخادم. يبقى المخزون والطلبات والصور المحلية في المتصفح فقط.'}</p>}
    {message && <p className="admin-feedback" role="status">{message}</p>}
    <AdminCatalogTransfer en={en} onChanged={() => setVersion(n => n + 1)} />
    <div className="admin-filters"><label>{en ? 'Search' : 'بحث'}<input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder={en ? 'Arabic name, English name, slug or SKU' : 'الاسم العربي أو الإنجليزي أو slug أو SKU'} /></label><label>{en ? 'Type' : 'النوع'}<select value={kind} onChange={e => setKind(e.target.value)}><option value="all">{en ? 'All types' : 'كل الأنواع'}</option>{kinds.map(k => <option value={k.id} key={k.id}>{en ? kindEn[k.id] : k.label}</option>)}</select></label><label>{en ? 'Status' : 'الحالة'}<select value={status} onChange={e => setStatus(e.target.value)}><option value="all">{en ? 'All statuses' : 'كل الحالات'}</option>{(Object.keys(labels) as ProductStatus[]).map(x => <option key={x} value={x}>{labels[x][en ? 1 : 0]}</option>)}</select></label><label>{en ? 'Sort' : 'الترتيب'}<select value={sort} onChange={e => setSort(e.target.value)}><option value="name">{en ? 'Name' : 'الاسم'}</option><option value="modified">{en ? 'Last modified' : 'آخر تعديل'}</option></select></label></div>
    {catalogSource === 'api' && loadError && <p className="admin-error" role="alert">{loadError} <button type="button" onClick={() => { setLoading(true); setVersion(n => n + 1) }}>{en ? 'Retry' : 'إعادة المحاولة'}</button> <Link to={en ? '/en/admin/login' : '/admin/login'}>{en ? 'Sign in' : 'تسجيل الدخول'}</Link></p>}
    {loading ? <p role="status">{en ? 'Loading products…' : 'جارٍ تحميل المنتجات…'}</p> : !loadError && (visible.length ? <><div className="admin-table-wrap"><table><thead><tr><th>{en ? 'Product' : 'المنتج'}</th><th>{en ? 'Type' : 'النوع'}</th><th>{en ? 'Status' : 'الحالة'}</th><th>{en ? 'Last modified' : 'آخر تعديل'}</th><th>{en ? 'Actions' : 'الإجراءات'}</th></tr></thead><tbody>{visible.map(x => <tr key={x.slug}><td><div className="admin-product-cell">{x.gallery.find(p => p.primary) && photoUrl(x.gallery.find(p => p.primary)!) ? <img src={photoUrl(x.gallery.find(p => p.primary)!)} alt="" /> : <span className="admin-image-empty" aria-hidden="true" />}<span><strong>{x.name}</strong><small dir="ltr">{x.nameEn}</small><small dir="ltr">{x.slug}</small></span></div></td><td>{en ? kindEn[x.kind] : kinds.find(k => k.id === x.kind)?.label}</td><td><span className="admin-status">{labels[x.status][en ? 1 : 0]}</span></td><td>{x.updatedAt ? new Intl.DateTimeFormat(en ? 'en' : 'ar', { dateStyle: 'medium' }).format(new Date(x.updatedAt)) : '—'}</td><td><div className="admin-row-actions"><Link to={`${base}/${x.slug}/edit`}>{en ? 'Edit' : 'تعديل'}</Link><button type="button" ref={confirm?.slug === x.slug ? opener : undefined} onClick={e => { opener.current = e.currentTarget; setConfirm(x) }}>{x.status === 'archived' ? (en ? 'Restore' : 'استعادة') : (en ? 'Archive' : 'أرشفة')}</button></div></td></tr>)}</tbody></table></div><nav className="admin-pages" aria-label={en ? 'Product pages' : 'صفحات المنتجات'}><button disabled={page <= 1} onClick={() => setPage(n => n - 1)}>{en ? 'Previous' : 'السابق'}</button><span>{Math.min(page, pages)} / {pages}</span><button disabled={page >= pages} onClick={() => setPage(n => n + 1)}>{en ? 'Next' : 'التالي'}</button></nav></> : <div className="admin-empty"><p>{!query && kind === 'all' && status === 'all' ? (en ? 'No products have been saved on the server yet.' : 'لم تُحفظ منتجات على الخادم بعد.') : (en ? 'No products match these filters.' : 'لا توجد منتجات تطابق البحث والفلاتر.')}</p><button onClick={reset}>{en ? 'Reset filters' : 'إعادة ضبط الفلاتر'}</button></div>)}
    <dialog ref={dialog} className="admin-confirm" aria-labelledby="admin-confirm-title" onClose={() => { setConfirm(null); opener.current?.focus() }}><h3 id="admin-confirm-title">{confirm?.status === 'archived' ? (en ? 'Restore product?' : 'استعادة المنتج؟') : (en ? 'Archive product?' : 'أرشفة المنتج؟')}</h3><p>{confirm?.name} / {confirm?.nameEn}</p><div><button disabled={busy} onClick={() => setConfirm(null)}>{en ? 'Cancel' : 'إلغاء'}</button><button disabled={busy} className="admin-primary" onClick={() => void archive()}>{confirm?.status === 'archived' ? (en ? 'Restore as draft' : 'استعادة كمسودة') : (en ? 'Archive' : 'أرشفة')}</button></div></dialog>
  </section>
}
