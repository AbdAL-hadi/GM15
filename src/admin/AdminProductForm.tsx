import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { kinds, kindEn, type Kind } from '../thetia/catalog'
import { proposeSlug, saveProductWithImages, useAdminCatalogState, useProducts, validateProduct, type ManagedProduct, type ProductStatus } from '../thetia/catalogStore'
import { adminProduct, catalogSource, fromApi } from '../thetia/catalogApi'
import { adminCatalogStore, publicCatalogStore } from '../thetia/apiCatalogStore'
import { saveApiProduct } from './catalogEditorApi'
import { planCatalogTransfer } from './catalogTransfer'
import AdminVariantGallery from './AdminVariantGallery'
import AdminScentContent from './AdminScentContent'

const blank: ManagedProduct = { slug: '', name: '', nameEn: '', kind: 'perfume', description: '', descriptionEn: '', taglineAr: '', taglineEn: '', storyAr: '', storyEn: '', scentNotes: [], status: 'draft', updatedAt: null, data: null, variants: [], gallery: [] }
export default function AdminProductForm() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const en = pathname.startsWith('/en/')
  const base = en ? '/en/admin/products' : '/admin/products'
  const { slug } = useParams()
  const rows = useProducts()
  const adminState = useAdminCatalogState()
  const existing = rows.find(x => x.slug === slug)
  const [form, setForm] = useState<ManagedProduct>(() => existing ?? blank)
  const [editedSlug, setEditedSlug] = useState(false)
  const [error, setError] = useState('')
  const [errorCode, setErrorCode] = useState('')
  const [saved, setSaved] = useState(false)
  const [busy, setBusy] = useState(false)
  const [latest, setLatest] = useState<ManagedProduct | null>(null)
  const initialized = useRef('')
  const busyRef = useRef(false)
  const files = useRef(new Map<string, File>())
  const previews = useRef(new Map<string, string>())
  const [confirmLeave, setConfirmLeave] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const cancelButton = useRef<HTMLButtonElement>(null)
  const dirty = JSON.stringify({ ...form, updatedAt: null }) !== JSON.stringify({ ...(existing ?? blank), updatedAt: null })
  useEffect(() => { if (catalogSource === 'api' && slug && existing && initialized.current !== slug) { initialized.current = slug; setForm(existing) } }, [slug, existing])
  useEffect(() => { const warn = (e: BeforeUnloadEvent) => { if (dirty && !saved) { e.preventDefault(); e.returnValue = '' } }; window.addEventListener('beforeunload', warn); return () => window.removeEventListener('beforeunload', warn) }, [dirty, saved])
  useEffect(() => { if (confirmLeave && !dialog.current?.open) dialog.current?.showModal(); if (!confirmLeave && dialog.current?.open) dialog.current.close() }, [confirmLeave])
  useEffect(() => () => { previews.current.forEach(url => URL.revokeObjectURL(url)) }, [])
  const set = <K extends keyof ManagedProduct>(key: K, value: ManagedProduct[K]) => { setForm(x => ({ ...x, [key]: value })); setSaved(false); setError(''); setErrorCode('') }
  const change = (next: ManagedProduct) => { setForm(next); setSaved(false); setError(''); setErrorCode('') }
  const messages: Record<string, [string, string]> = { required: ['الاسم والوصف العربيان مطلوبان؛ المنتج الجديد يحتاج الاسم والوصف بالإنجليزية أيضًا.', 'Arabic name and description are required; new products also need English name and description.'], slug: ['استخدم أحرفًا إنجليزية صغيرة وأرقامًا وشرطات في slug.', 'Use lowercase letters, numbers, and hyphens for the slug.'], duplicate: ['هذا slug مستخدم لمنتج آخر.', 'This slug belongs to another product.'], immutable: ['لا يمكن تغيير slug لمنتج موجود.', 'Existing product slugs cannot be changed.'], incomplete: ['النشر يتطلب صورة رئيسية وخيار شراء مفعّلًا وصالحًا. حوّل المنتج لمسودة أولًا إذا أردت تعطيل آخر خيار.', 'Publishing needs a primary image and a valid enabled option. Switch to draft before disabling the last option.'], storage: ['تعذر الحفظ المحلي. تحقق من مساحة التخزين أو إعدادات المتصفح.', 'Local saving failed. Check browser storage settings or available space.'], migration: ['بيانات الكتالوج المحلية قديمة أو تالفة. حُفظت دون استبدال؛ أصلحها أو صدّرها قبل متابعة التحرير.', 'The local catalog cannot be read safely. Its original data was preserved; repair or export it before editing.'], 'image-storage': ['تعذر حفظ الصور في هذا المتصفح. لم تُطبّق التعديلات.', 'Images could not be saved in this browser. Changes were not applied.'], 'variant-required': ['أدخل تسمية وSKU لكل خيار جديد.', 'Enter a label and SKU for every new option.'], 'variant-price': ['السعر يجب أن يكون موجبًا وبحد أقصى منزلتين عشريتين.', 'Price must be positive with at most two decimal places.'], 'variant-compare': ['السعر السابق يجب أن يكون أكبر من الحالي وبحد أقصى منزلتين عشريتين.', 'Compare-at price must exceed the current price and use at most two decimals.'], 'variant-sku': ['SKU مكرر بين الخيارات.', 'Duplicate SKU between options.'], 'variant-label': ['تسمية الخيار مكررة.', 'Duplicate option label.'], 'variant-default': ['اختر خيارًا افتراضيًا مفعّلًا.', 'Select an enabled default option.'], 'note-required': ['تحتاج كل نوتة إلى معرّف واسم عربي ومرحلة صالحة.', 'Each note needs an ID, Arabic name, and valid stage.'], 'note-duplicate': ['لا يمكن تكرار النوتة في المرحلة نفسها.', 'A note cannot appear twice in the same stage.'] }
  if (catalogSource === 'api' && slug && adminState.status === 'loading') return <section className="admin-panel" role="status">{en ? 'Loading product…' : 'جارٍ تحميل المنتج…'}</section>
  if (catalogSource === 'api' && slug && adminState.status === 'error' && !existing) return <section className="admin-panel" role="alert"><p>{en ? 'Could not load this product.' : 'تعذّر تحميل المنتج.'}</p><button onClick={() => void adminCatalogStore.refresh()}>{en ? 'Retry' : 'إعادة المحاولة'}</button></section>
  if (catalogSource === 'api' && slug && existing && initialized.current !== slug) return <section className="admin-panel" role="status">{en ? 'Loading product…' : 'جارٍ تحميل المنتج…'}</section>
  if (slug && !existing) return <section className="admin-panel"><h2>{en ? 'Product not found' : 'المنتج غير موجود'}</h2><Link className="admin-primary" to={base}>{en ? 'Back to products' : 'العودة إلى المنتجات'}</Link></section>
  const submit = async (e: FormEvent) => {
    e.preventDefault(); if (busyRef.current) return
    busyRef.current = true; setBusy(true); setError('')
    try {
      const issue = validateProduct(form, rows, slug)
      if (issue) throw new Error(issue)
      if (catalogSource === 'api') {
        if (files.current.size || form.gallery.some(p => p.source === 'local')) throw new Error('local-image')
        let result
        try { result = await saveApiProduct(form, existing) }
        catch (cause) {
          if (!slug) {
            // A lost response can follow a successful create. Check the stable ID before retrying.
            try {
              const current = await adminProduct(form.slug)
              if (current.status !== 'draft' || planCatalogTransfer([form], [current], 'saved').rows[0]?.state !== 'unchanged') throw cause
              result = current
            } catch { throw cause }
          } else throw cause
        }
        const savedRow = fromApi(result, true)
        adminCatalogStore.upsert(result)
        void publicCatalogStore.refresh()
        setForm(savedRow); setLatest(null)
        if (!slug) navigate(`${base}/${savedRow.slug}/edit`, { replace: true })
      } else {
        const localIssue = await saveProductWithImages(form, files.current, slug)
        if (localIssue) throw new Error(localIssue)
        files.current.clear()
        if (!slug) navigate(`${base}/${form.slug}/edit`, { replace: true })
      }
      setSaved(true)
      setErrorCode('')
    } catch (cause) {
      const code = cause instanceof Error ? cause.message : 'connection'
      setErrorCode(code)
      if (catalogSource === 'api' && slug && code === 'conflict' && existing?.id) {
        try { const current = await adminProduct(existing.id); adminCatalogStore.upsert(current); setLatest(fromApi(current, true)) } catch { /* keep editor changes */ }
      }
      setError(code === 'local-image' ? (en ? 'Local browser images cannot be saved to the shared server. Add a permanent image URL or wait for the upload stage.' : 'لا يمكن حفظ صور المتصفح على الخادم المشترك. أضف رابط صورة دائمًا أو انتظر مرحلة الرفع.') : code === 'conflict' ? (en ? 'A newer server version exists. Your edits are still here; review the latest version below.' : 'توجد نسخة أحدث على الخادم. تعديلاتك باقية؛ راجع النسخة الأخيرة أدناه.') : code === 'session' ? (en ? 'Admin session expired. Sign in and retry without discarding this form.' : 'انتهت جلسة الإدارة. سجّل الدخول وأعد المحاولة دون حذف النموذج.') : messages[code]?.[en ? 1 : 0] ?? code)
    } finally { busyRef.current = false; setBusy(false) }
  }
  return <section className="admin-editor"><div className="admin-editor-head"><div><span className="admin-kicker">{en ? 'PRODUCTS' : 'المنتجات'}</span><h2>{slug ? (en ? 'Edit product' : 'تعديل المنتج') : (en ? 'Add product' : 'إضافة منتج')}</h2></div><Link to={base} onClick={e => { if (dirty && !saved) { e.preventDefault(); setConfirmLeave(true) } }}>{en ? 'Back to products' : 'العودة إلى المنتجات'}</Link></div>
    {saved && <p className="admin-feedback" role="status">{catalogSource === 'api' ? (en ? 'Product saved on the server.' : 'حُفظ المنتج على الخادم.') : (en ? 'Product saved locally.' : 'تم حفظ المنتج محليًا.')}</p>}{error && <p className="admin-error" role="alert">{error} {errorCode === 'session' && <a href={en ? '/en/admin/login' : '/admin/login'} target="_blank" rel="noreferrer">{en ? 'Open login in another tab' : 'افتح صفحة الدخول في تبويب آخر'}</a>}</p>}
    {latest && <div className="admin-panel" role="status"><strong>{en ? 'Latest server version' : 'أحدث نسخة من الخادم'}</strong><p>{latest.name} / {latest.nameEn} · revision {latest.revision} · {latest.status}</p><p>{latest.description}</p><button type="button" onClick={() => { setForm(latest); setLatest(null); setError(''); setSaved(false); adminCatalogStore.refresh().catch(() => {}) }}>{en ? 'Replace my edits with latest version' : 'استبدال تعديلاتي بالنسخة الأحدث'}</button><p>{en ? 'Your edits remain in the form until you choose this action.' : 'تبقى تعديلاتك في النموذج حتى تختار هذا الإجراء.'}</p></div>}
    <form onSubmit={submit} noValidate><div className="admin-form-grid"><label>{en ? 'Arabic name' : 'الاسم العربي'}<input required dir="rtl" aria-invalid={errorCode === 'required' || errorCode.includes('nameAr')} value={form.name} onChange={e => set('name', e.target.value)} />{(errorCode === 'required' || errorCode.includes('nameAr')) && <small className="admin-error">{en ? 'Enter the Arabic name.' : 'أدخل الاسم بالعربية.'}</small>}</label><label>{en ? 'English name' : 'الاسم الإنجليزي'}<input required dir="ltr" aria-invalid={errorCode === 'required' || errorCode.includes('nameEn')} value={form.nameEn} onChange={e => { const name = e.target.value; set('nameEn', name); if (!slug && !editedSlug) setForm(x => ({ ...x, nameEn: name, slug: proposeSlug(name) })) }} />{(errorCode === 'required' || errorCode.includes('nameEn')) && <small className="admin-error">{en ? 'Enter the English name.' : 'أدخل الاسم بالإنجليزية.'}</small>}</label><label>Slug<input required dir="ltr" readOnly={!!slug} aria-invalid={errorCode === 'slug' || errorCode.includes('slug')} value={form.slug} onChange={e => { setEditedSlug(true); set('slug', e.target.value) }} /><small>{slug ? (en ? 'Cannot be changed after creation.' : 'لا يمكن تغييره بعد إنشاء المنتج.') : (en ? 'Unique link identifier.' : 'معرّف فريد للرابط.')}</small></label><label>{en ? 'Type' : 'نوع المنتج'}<select value={form.kind} onChange={e => set('kind', e.target.value as Kind)}>{kinds.map(k => <option key={k.id} value={k.id}>{en ? kindEn[k.id] : k.label}</option>)}</select></label><label>{en ? 'Status' : 'الحالة'}<select value={form.status} onChange={e => set('status', e.target.value as ProductStatus)} disabled={!slug}><option value="draft">{en ? 'Draft' : 'مسودة'}</option><option value="published">{en ? 'Published' : 'منشور'}</option><option value="archived">{en ? 'Archived' : 'مؤرشف'}</option></select></label></div>
      <AdminScentContent form={form} rows={rows} change={change} en={en} serverIssue={errorCode} />
      <AdminVariantGallery form={form} change={change} files={files.current} previews={previews.current} en={en} serverIssue={errorCode} />
      <p className="admin-form-note">{en ? 'New products save as drafts. Publishing requires a valid enabled option and primary image.' : 'المنتج الجديد يُحفظ كمسودة. النشر يتطلب خيار شراء صالحًا ومفعّلًا وصورة رئيسية.'}</p><div className="admin-form-actions"><button type="submit" className="admin-primary" disabled={busy}>{busy ? (en ? 'Saving…' : 'جارٍ الحفظ…') : (en ? 'Save product' : 'حفظ المنتج')}</button><button type="button" ref={cancelButton} onClick={() => { if (dirty && !saved) setConfirmLeave(true); else navigate(base) }}>{en ? 'Cancel' : 'إلغاء'}</button></div></form>
    <dialog ref={dialog} className="admin-confirm" aria-labelledby="admin-leave-title" onClose={() => { setConfirmLeave(false); cancelButton.current?.focus() }}><h3 id="admin-leave-title">{en ? 'Discard unsaved changes?' : 'تجاهل التعديلات غير المحفوظة؟'}</h3><p>{en ? 'Your edits will be lost.' : 'ستفقد التعديلات التي لم تحفظها.'}</p><div><button onClick={() => setConfirmLeave(false)}>{en ? 'Keep editing' : 'متابعة التعديل'}</button><Link className="admin-primary" to={base}>{en ? 'Discard changes' : 'تجاهل التعديلات'}</Link></div></dialog>
  </section>
}
