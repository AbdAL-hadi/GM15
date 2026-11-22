import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import type { ManagedProduct } from '../thetia/catalogStore'
import { photoUrl } from '../thetia/catalogStore'
import { validateImage } from '../thetia/imageStore'
import { optionType, type ProductPhoto, type Variant } from '../thetia/variants'
import { catalogSource, permanentImage } from '../thetia/catalogApi'

type Props = {
  form: ManagedProduct
  change: (form: ManagedProduct) => void
  files: Map<string, File>
  previews: Map<string, string>
  en: boolean
  serverIssue?: string
}

const move = <T,>(rows: T[], from: number, by: number) => {
  const next = [...rows]
  const target = from + by
  if (target < 0 || target >= next.length) return next
  ;[next[from], next[target]] = [next[target], next[from]]
  return next
}

export default function AdminVariantGallery({ form, change, files, previews, en, serverIssue }: Props) {
  const [imageErrors, setImageErrors] = useState<string[]>([])
  const [variantError, setVariantError] = useState('')
  const [remoteUrl, setRemoteUrl] = useState('')
  const [remove, setRemove] = useState<ProductPhoto | null>(null)
  const removeDialog = useRef<HTMLDialogElement>(null)
  const removeOpener = useRef<HTMLButtonElement>(null)
  useEffect(() => { if (remove && !removeDialog.current?.open) removeDialog.current?.showModal(); if (!remove && removeDialog.current?.open) removeDialog.current.close() }, [remove])
  const variants = form.variants
  const gallery = form.gallery
  const setVariants = (next: Variant[]) => change({ ...form, variants: next })
  const setGallery = (next: ProductPhoto[]) => change({ ...form, gallery: next })
  const editVariant = (id: string, patch: Partial<Variant>) => setVariants(variants.map(v => v.id === id ? { ...v, ...patch } : v))
  const addVariant = () => setVariants([...variants, { id: crypto.randomUUID(), sku: '', type: optionType(form.kind), label: '', price: 0, compareAt: null, enabled: true, default: !variants.some(v => v.default), demo: false }])
  const toggleVariant = (v: Variant) => {
    if (v.enabled && form.status === 'published' && variants.filter(x => x.enabled).length === 1) {
      setVariantError(en ? 'Switch this product to draft before disabling its last purchase option.' : 'حوّل المنتج إلى مسودة قبل تعطيل آخر خيار شراء.')
      return
    }
    setVariantError('')
    const next = variants.map(x => x.id === v.id ? { ...x, enabled: !v.enabled, default: v.enabled ? false : x.default } : x)
    if (v.default && v.enabled) { const first = next.find(x => x.enabled); if (first) first.default = true }
    if (!v.enabled && !next.some(x => x.default)) { const selected = next.find(x => x.enabled); if (selected) selected.default = true }
    setVariants(next)
  }
  const pickImages = async (event: ChangeEvent<HTMLInputElement>) => {
    const incoming = Array.from(event.target.files ?? [])
    event.target.value = ''
    const failures: string[] = []
    const accepted: ProductPhoto[] = []
    for (const file of incoming) {
      if (gallery.length + accepted.length >= 8) { failures.push(`${file.name}: ${en ? 'Maximum 8 images.' : 'الحد الأقصى 8 صور.'}`); continue }
      const issue = await validateImage(file)
      if (issue) { failures.push(`${file.name}: ${issue === 'image-size' ? (en ? 'Over 5 MB' : 'أكبر من 5MB') : issue === 'image-type' ? (en ? 'Use JPEG, PNG, or WebP' : 'استخدم JPEG أو PNG أو WebP') : (en ? 'Image could not be decoded' : 'تعذر فتح الصورة')}`); continue }
      const id = crypto.randomUUID()
      files.set(id, file)
      previews.set(id, URL.createObjectURL(file))
      accepted.push({ id, source: 'local', altAr: form.name || file.name, altEn: form.nameEn || file.name, primary: gallery.length === 0 && accepted.length === 0 })
    }
    setImageErrors(failures)
    if (accepted.length) setGallery([...gallery, ...accepted])
  }
  const addPermanentPhoto = () => {
    if (!permanentImage(remoteUrl) || gallery.length >= 8) { setImageErrors([en ? 'Enter a permanent HTTPS or public root-relative image URL.' : 'أدخل رابط HTTPS دائمًا أو مسار صورة عامة صالحًا.']); return }
    setGallery([...gallery, { id: crypto.randomUUID(), source: 'remote', url: remoteUrl.trim(), altAr: form.name, altEn: form.nameEn, primary: gallery.length === 0 }])
    setRemoteUrl(''); setImageErrors([])
  }
  const deletePhoto = () => {
    if (!remove) return
    const next = gallery.filter(p => p.id !== remove.id)
    if (remove.primary && next.length) next[0] = { ...next[0], primary: true }
    setGallery(next)
    files.delete(remove.id)
    const preview = previews.get(remove.id)
    if (preview) { URL.revokeObjectURL(preview); previews.delete(remove.id) }
    setRemove(null)
  }
  return <>
    <section className="admin-editor-section" aria-labelledby="admin-variants-heading">
      <div className="admin-section-heading"><div><h3 id="admin-variants-heading">{en ? 'Purchase options' : 'خيارات الشراء'}</h3><p>{en ? 'Prices are in ILS. Existing demo prices remain marked as demo.' : 'الأسعار بالشيكل. تبقى الأسعار التجريبية القديمة معلّمة كتجريبية.'}</p></div><button type="button" onClick={addVariant}>{en ? 'Add option' : 'إضافة خيار'}</button></div>
      {(variantError || serverIssue?.includes('option') || serverIssue?.includes('variant')) && <p className="admin-error" role="alert">{variantError || serverIssue}</p>}
      {variants.length === 0 && <p className="admin-form-note">{en ? 'No options yet. Drafts can be saved without options.' : 'لا توجد خيارات بعد. يمكن حفظ المسودة دون خيارات.'}</p>}
      <div className="admin-variant-list">{variants.map((v, index) => <fieldset className="admin-variant" key={v.id}><legend>{en ? `Option ${index + 1}` : `الخيار ${index + 1}`}{v.demo && <small> · DEMO</small>}</legend><div className="admin-variant-grid">
        <label>SKU<input dir="ltr" value={v.sku} onChange={e => editVariant(v.id, { sku: e.target.value })} placeholder={v.demo ? (en ? 'Legacy demo option' : 'خيار تجريبي قديم') : ''} /></label>
        <label>{en ? 'Option type' : 'نوع الخيار'}<select value={v.type} onChange={e => editVariant(v.id, { type: e.target.value as Variant['type'] })}><option value="size">{en ? 'Size' : 'حجم'}</option><option value="fit">{en ? 'Fit' : 'مقاس'}</option><option value="pack">{en ? 'Pack' : 'عبوة'}</option></select></label>
        <label>{en ? 'Label' : 'التسمية'}<input value={v.label} onChange={e => editVariant(v.id, { label: e.target.value })} placeholder="50 mL" /></label>
        <label>{en ? 'Price (₪)' : 'السعر (₪)'}<input type="number" min="0.01" step="0.01" value={v.price || ''} onChange={e => editVariant(v.id, { price: Number(e.target.value) })} /></label>
        <label>{en ? 'Compare-at (optional)' : 'السعر السابق (اختياري)'}<input type="number" min="0.01" step="0.01" value={v.compareAt ?? ''} onChange={e => editVariant(v.id, { compareAt: e.target.value === '' ? null : Number(e.target.value) })} /></label>
      </div><div className="admin-inline-actions"><label><input type="checkbox" checked={v.enabled} onChange={() => toggleVariant(v)} /> {en ? 'Enabled' : 'مفعّل'}</label><label><input type="radio" name="default-variant" checked={v.default} disabled={!v.enabled} onChange={() => setVariants(variants.map(x => ({ ...x, default: x.id === v.id })))} /> {en ? 'Default' : 'افتراضي'}</label><button type="button" disabled={index === 0} onClick={() => setVariants(move(variants, index, -1))}>{en ? 'Move up' : 'للأعلى'}</button><button type="button" disabled={index === variants.length - 1} onClick={() => setVariants(move(variants, index, 1))}>{en ? 'Move down' : 'للأسفل'}</button><button type="button" onClick={() => { if (form.status === 'published' && v.enabled && variants.filter(x => x.enabled).length === 1) { setVariantError(en ? 'Switch to draft before removing the last option.' : 'حوّل المنتج إلى مسودة قبل حذف آخر خيار.'); return } setVariantError(''); const remaining = variants.filter(x => x.id !== v.id); const replacement = v.default ? remaining.find(x => x.enabled)?.id : undefined; setVariants(remaining.map(x => ({ ...x, default: replacement ? x.id === replacement : x.default }))) }}>{en ? 'Remove' : 'إزالة'}</button></div></fieldset>)}</div>
    </section>
    <section className="admin-editor-section" aria-labelledby="admin-gallery-heading"><div className="admin-section-heading"><div><h3 id="admin-gallery-heading">{en ? 'Product images' : 'صور المنتج'}</h3><p>{en ? `${gallery.length}/8 images.` : `${gallery.length}/8 صور.`}</p></div>{catalogSource === 'local' && <label className="admin-upload">{en ? 'Choose images' : 'اختيار صور'}<input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={pickImages} disabled={gallery.length >= 8} /></label>}</div>
      {catalogSource === 'api' ? <div className="admin-note-add"><label>{en ? 'Permanent image URL' : 'رابط صورة دائم'}<input dir="ltr" type="url" value={remoteUrl} onChange={e => setRemoteUrl(e.target.value)} placeholder="https://… /assets/…" /></label><button type="button" disabled={gallery.length >= 8 || !remoteUrl.trim()} onClick={addPermanentPhoto}>{en ? 'Add image' : 'إضافة صورة'}</button></div> : <p className="admin-form-note">{en ? 'Uploaded images stay in this browser until a backend upload service is connected.' : 'الصور المضافة محفوظة في هذا المتصفح فقط إلى حين ربط خدمة رفع بالـBackend.'}</p>}
      {catalogSource === 'api' && <p className="admin-form-note">{en ? 'Upload of local files to shared storage will come in a later stage. Browser-only images cannot be saved here.' : 'رفع الملفات المحلية إلى التخزين المشترك سيأتي لاحقًا. لا يمكن حفظ صور المتصفح هنا.'}</p>}
      {serverIssue?.includes('gallery') && <p className="admin-error" role="alert">{serverIssue}</p>}
      {imageErrors.length > 0 && <ul className="admin-image-errors" role="alert">{imageErrors.map((message, index) => <li key={index}>{message}</li>)}</ul>}
      {gallery.length === 0 && <p className="admin-form-note">{en ? 'No images yet. A primary image is required to publish.' : 'لا توجد صور بعد. الصورة الرئيسية مطلوبة للنشر.'}</p>}
      <div className="admin-gallery">{gallery.map((p, index) => <div className="admin-gallery-item" key={p.id}><div className="admin-gallery-preview">{(previews.get(p.id) || photoUrl(p)) ? <img src={previews.get(p.id) || photoUrl(p)} alt={p.altAr} /> : <span>{en ? 'Preview unavailable' : 'المعاينة غير متاحة'}</span>}</div><div className="admin-inline-actions"><label><input type="radio" name="primary-photo" checked={p.primary} onChange={() => setGallery(gallery.map(x => ({ ...x, primary: x.id === p.id })))} /> {en ? 'Primary' : 'رئيسية'}</label><button type="button" disabled={index === 0} onClick={() => setGallery(move(gallery, index, -1))}>{en ? 'Up' : 'أعلى'}</button><button type="button" disabled={index === gallery.length - 1} onClick={() => setGallery(move(gallery, index, 1))}>{en ? 'Down' : 'أسفل'}</button><button type="button" onClick={e => { removeOpener.current = e.currentTarget; setRemove(p) }}>{en ? 'Delete' : 'حذف'}</button></div><label>{en ? 'Arabic alt text' : 'النص البديل بالعربية'}<input dir="rtl" value={p.altAr} onChange={e => setGallery(gallery.map(x => x.id === p.id ? { ...x, altAr: e.target.value } : x))} /></label><label>{en ? 'English alt text' : 'English alt text'}<input dir="ltr" value={p.altEn} onChange={e => setGallery(gallery.map(x => x.id === p.id ? { ...x, altEn: e.target.value } : x))} /></label></div>)}</div>
    </section>
    <dialog ref={removeDialog} className="admin-confirm" aria-labelledby="admin-delete-photo-title" onClose={() => { setRemove(null); removeOpener.current?.focus() }}><h3 id="admin-delete-photo-title">{en ? 'Remove this image?' : 'حذف هذه الصورة؟'}</h3><p>{en ? 'The change will take effect when you save the product.' : 'سيُطبّق التغيير عند حفظ المنتج.'}</p><div><button type="button" onClick={() => setRemove(null)}>{en ? 'Cancel' : 'إلغاء'}</button><button type="button" className="admin-primary" onClick={deletePhoto}>{en ? 'Remove image' : 'حذف الصورة'}</button></div></dialog>
  </>
}
