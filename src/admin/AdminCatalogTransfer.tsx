import { useState } from 'react'
import { adminCatalogStore, publicCatalogStore } from '../thetia/apiCatalogStore'
import { backupCatalog, importOne, previewCatalogTransfer, type TransferPlan, type TransferRow } from './catalogTransfer'

export default function AdminCatalogTransfer({ en, onChanged }: { en: boolean; onChanged: () => void }) {
  const [plan, setPlan] = useState<TransferPlan | null>(null)
  const [backedUp, setBackedUp] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [report, setReport] = useState<TransferRow[]>([])
  const backup = async () => {
    setBusy(true); setError(''); setBackedUp(false)
    try {
      const bytes = await backupCatalog()
      const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: 'application/zip' }))
      const link = document.createElement('a'); link.href = url; link.download = `thetia-local-catalog-${new Date().toISOString().slice(0, 10)}.zip`; link.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 30_000)
      setBackedUp(true)
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Backup failed') }
    finally { setBusy(false) }
  }
  const preview = async () => {
    setBusy(true); setError('')
    try { setPlan(await previewCatalogTransfer()); setReport([]) }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Preview failed') }
    finally { setBusy(false) }
  }
  const execute = async () => {
    if (!plan || !backedUp || busy) return
    setBusy(true); setError('')
    const result: TransferRow[] = []
    try {
      for (const row of plan.rows.filter(x => x.state === 'new')) {
        try { result.push(await importOne(row.product)) }
        catch (cause) { result.push({ product: row.product, state: 'failed', issue: cause instanceof Error ? cause.message : 'Network error; recheck before retry' }) }
        setReport([...result])
      }
      await Promise.all([adminCatalogStore.refresh(), publicCatalogStore.refresh()])
      onChanged()
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not refresh after transfer') }
    finally { setBusy(false) }
  }
  return <details className="admin-transfer"><summary>{en ? 'Local catalog backup and transfer' : 'نسخة الكتالوج المحلي ونقله'}</summary>
    <p>{en ? 'Products become shared only after an explicit import. Inventory, orders, quiz attempts and browser photos remain local.' : 'تصبح المنتجات مشتركة فقط بعد النقل الصريح. يبقى المخزون والطلبات ومحاولات الاختبار وصور المتصفح محلية.'}</p>
    <div className="admin-form-actions"><button type="button" disabled={busy} onClick={() => void backup()}>{en ? 'Download complete backup' : 'تنزيل نسخة احتياطية كاملة'}</button><button type="button" disabled={busy} onClick={() => void preview()}>{en ? 'Preview transfer' : 'معاينة خطة النقل'}</button></div>
    {backedUp && <p role="status">{en ? 'Backup ZIP was prepared for download; keep it before importing.' : 'جهز ملف ZIP للتنزيل؛ احتفظ به قبل النقل.'}</p>}
    {error && <p className="admin-error" role="alert">{error}</p>}
    {plan && <><p role="status">{en ? `Source: ${plan.source}. Create ${plan.count.create}; skip ${plan.count.skip}; pending ${plan.count.pending}.` : `المصدر: ${plan.source === 'saved' ? 'الكتالوج المحفوظ' : 'بيانات البداية'}. جديد ${plan.count.create}؛ متجاوز ${plan.count.skip}؛ معلّق ${plan.count.pending}.`}</p>
      <div className="admin-table-wrap"><table><thead><tr><th>{en ? 'Product / ID / slug' : 'المنتج / المعرّف / الرابط'}</th><th>{en ? 'Status' : 'الحالة'}</th><th>{en ? 'Plan' : 'الخطة'}</th><th>{en ? 'Result / reason' : 'النتيجة / السبب'}</th></tr></thead><tbody>{plan.rows.map(row => { const outcome = report.find(x => x.product.slug === row.product.slug); return <tr key={row.product.slug}><td>{row.product.name}<small dir="ltr">{row.product.id || row.product.slug} / {row.product.slug}</small></td><td>{row.product.status}</td><td>{row.state}</td><td>{outcome ? `${outcome.state}: ${outcome.issue}` : row.issue || '—'}</td></tr> })}</tbody></table></div>
      {report.length > 0 && <p role="status">{en ? `Processed ${report.length}: ${report.filter(x => x.state === 'unchanged').length} imported/already present, ${report.filter(x => x.state === 'conflict').length} conflicts, ${report.filter(x => x.state === 'invalid').length} invalid, ${report.filter(x => x.state === 'failed').length} failed.` : `عولج ${report.length}: ${report.filter(x => x.state === 'unchanged').length} نُقل/موجود، ${report.filter(x => x.state === 'conflict').length} تعارض، ${report.filter(x => x.state === 'invalid').length} غير صالح، ${report.filter(x => x.state === 'failed').length} فشل.`}</p>}
      {plan.count.create > 0 && <button type="button" className="admin-primary" disabled={busy || !backedUp} onClick={() => void execute()}>{busy ? (en ? 'Importing…' : 'جارٍ النقل…') : (en ? 'Import planned products' : 'نقل المنتجات الجديدة في الخطة')}</button>}
      {!backedUp && <p className="admin-form-note">{en ? 'Download a complete backup before importing.' : 'نزّل نسخة احتياطية كاملة قبل النقل.'}</p>}
      <p className="admin-form-note">{en ? 'Reopen preview to review conflicts or retry uncertain results. No server product is overwritten or deleted.' : 'أعد المعاينة لمراجعة التعارضات أو إعادة محاولة نتيجة غير واضحة. لا يُستبدل أو يُحذف أي منتج من الخادم.'}</p>
    </>}
  </details>
}
