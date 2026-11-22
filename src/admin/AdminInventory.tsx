import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { kinds, kindEn } from '../thetia/catalog'
import { photoUrl, useProducts, type ManagedProduct } from '../thetia/catalogStore'
import { calculateMovement, inventoryService, isUnitCount, stockFor, stockState, useInventory, type MovementType, type StockState } from '../thetia/inventoryStore'
import type { Variant } from '../thetia/variants'

type Row = { product: ManagedProduct; variant: Variant }
const perPage = 10
const stateNames: Record<StockState, [string, string]> = { undefined: ['غير محدد', 'Undefined'], out: ['نافد', 'Out of stock'], low: ['منخفض', 'Low'], available: ['متوفر', 'Available'] }
const typeNames: Record<MovementType, [string, string]> = { opening: ['رصيد افتتاحي', 'Opening balance'], add: ['إضافة مخزون', 'Add stock'], damage: ['تالف / إخراج يدوي', 'Damage / manual removal'], adjust: ['تسوية جرد', 'Stock adjustment'] }
const statusNames = { published: ['منشور', 'Published'], draft: ['مسودة', 'Draft'], archived: ['مؤرشف', 'Archived'] }
const numberText = (n: number | null, en: boolean) => n === null ? (en ? 'Undefined' : 'غير محدد') : String(n)
const dateText = (date: string | null, en: boolean) => date ? new Intl.DateTimeFormat(en ? 'en' : 'ar', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(date)) : '—'
const errorText = (code: string, en: boolean) => ({ storage: en ? 'Could not save locally.' : 'تعذر الحفظ محليًا.', migration: en ? 'Stored inventory cannot be read. No data was overwritten.' : 'تعذر قراءة بيانات المخزون المحفوظة؛ لم تُستبدل.', stale: en ? 'Balance changed while this form was open. Review it and try again.' : 'تغير الرصيد أثناء فتح النموذج. راجع الرصيد ثم أعد المحاولة.', duplicate: en ? 'This movement was already recorded.' : 'سُجلت هذه الحركة مسبقًا.', invalid: en ? 'Enter a valid whole number and a reason.' : 'أدخل عددًا صحيحًا صالحًا وسببًا واضحًا.', 'opening-required': en ? 'Set an opening balance first.' : 'حدّد رصيدًا افتتاحيًا أولًا.', 'already-opened': en ? 'An opening balance already exists.' : 'الرصيد الافتتاحي محدد مسبقًا.', insufficient: en ? 'Cannot remove more than the current balance.' : 'لا يمكن إخراج كمية أكبر من الرصيد.', unchanged: en ? 'The balance has not changed.' : 'الرصيد لم يتغير.' }[code] ?? code)

export default function AdminInventory() {
  const route = useLocation()
  const en = route.pathname.startsWith('/en/')
  const base = en ? '/en/admin/products' : '/admin/products'
  const products = useProducts()
  const inventory = useInventory()
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState('all')
  const [state, setState] = useState(() => new URLSearchParams(route.search).get('state') ?? 'all')
  const [includeHidden, setIncludeHidden] = useState(false)
  const [page, setPage] = useState(1)
  const [target, setTarget] = useState<Row | null>(null)
  const [mode, setMode] = useState<'movement' | 'threshold' | 'history'>('movement')
  const [movementType, setMovementType] = useState<MovementType>('opening')
  const [amount, setAmount] = useState('')
  const [reason, setReason] = useState('')
  const [threshold, setThreshold] = useState('')
  const [expected, setExpected] = useState<number | null>(null)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [historyType, setHistoryType] = useState('all')
  const [historyProduct, setHistoryProduct] = useState('all')
  const [historyVariant, setHistoryVariant] = useState('all')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  const opener = useRef<HTMLButtonElement>(null)
  const busyRef = useRef(false)
  const requestId = useRef('')
  const allRows = useMemo(() => products.flatMap(product => product.variants.map(variant => ({ product, variant }))), [products])
  const counts = allRows.reduce((acc, row) => { acc[stockState(stockFor(inventory, row.product.slug, row.variant.id).quantity, stockFor(inventory, row.product.slug, row.variant.id).threshold)]++; return acc }, { undefined: 0, out: 0, low: 0, available: 0 })
  const filtered = allRows.filter(row => {
    const record = stockFor(inventory, row.product.slug, row.variant.id)
    return (includeHidden || row.product.status !== 'archived' && row.variant.enabled) && (kind === 'all' || row.product.kind === kind) && (state === 'all' || stockState(record.quantity, record.threshold) === state) && `${row.product.name} ${row.product.nameEn} ${row.variant.label} ${row.variant.sku}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())
  }).sort((a, b) => a.product.nameEn.localeCompare(b.product.nameEn) || a.variant.label.localeCompare(b.variant.label))
  const pages = Math.max(1, Math.ceil(filtered.length / perPage))
  const visible = filtered.slice((Math.min(page, pages) - 1) * perPage, Math.min(page, pages) * perPage)
  useEffect(() => { setPage(1) }, [query, kind, state, includeHidden])
  useEffect(() => { if (target && !dialog.current?.open) dialog.current?.showModal(); if (!target && dialog.current?.open) dialog.current.close() }, [target])
  const close = () => { if (!busyRef.current) setTarget(null) }
  const openDialog = (row: Row, nextMode: typeof mode, button: HTMLButtonElement) => {
    opener.current = button; setTarget(row); setMode(nextMode); setError(''); setMessage(''); setAmount(''); setReason('')
    const stock = stockFor(inventoryService.getSnapshot(), row.product.slug, row.variant.id)
    setExpected(stock.quantity); setThreshold(stock.threshold === null ? '' : String(stock.threshold)); setMovementType(stock.quantity === null ? 'opening' : 'add')
    setHistoryProduct(row.product.slug); setHistoryVariant(row.variant.id); setHistoryType('all'); setFrom(''); setTo(''); requestId.current = crypto.randomUUID()
  }
  const current = target ? stockFor(inventory, target.product.slug, target.variant.id) : null
  const parsedAmount = amount.trim() === '' ? NaN : Number(amount)
  const preview = current && calculateMovement(expected, movementType, parsedAmount, reason || 'preview')
  const saveMovement = () => {
    if (!target || busyRef.current) return
    busyRef.current = true; setBusy(true); setError('')
    const issue = inventoryService.recordMovement({ id: requestId.current, productId: target.product.slug, variantId: target.variant.id, productName: target.product.name, variantLabel: target.variant.label, sku: target.variant.sku, type: movementType, amount: parsedAmount, reason, expectedQuantity: expected })
    busyRef.current = false; setBusy(false)
    if (issue) { setError(errorText(issue, en)); if (issue === 'stale') setExpected(stockFor(inventoryService.getSnapshot(), target.product.slug, target.variant.id).quantity); return }
    setMessage(en ? 'Local demo movement saved.' : 'تم تسجيل الحركة محليًا للتجربة.'); setTarget(null)
  }
  const saveThreshold = () => {
    if (!target || busyRef.current) return
    const value = threshold.trim() === '' ? null : Number(threshold)
    if (value !== null && !isUnitCount(value)) { setError(errorText('invalid', en)); return }
    busyRef.current = true; setBusy(true)
    const issue = inventoryService.setThreshold(target.product.slug, target.variant.id, value)
    busyRef.current = false; setBusy(false)
    if (issue) { setError(errorText(issue, en)); return }
    setMessage(en ? 'Alert threshold saved locally.' : 'تم حفظ حد التنبيه محليًا.'); setTarget(null)
  }
  const history = inventory.movements.filter(x => (historyProduct === 'all' || x.productId === historyProduct) && (historyVariant === 'all' || x.variantId === historyVariant) && (historyType === 'all' || x.type === historyType) && (!from || x.createdAt.slice(0, 10) >= from) && (!to || x.createdAt.slice(0, 10) <= to)).reverse().sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const reset = () => { setQuery(''); setKind('all'); setState('all'); setIncludeHidden(false); setPage(1) }
  return <section className="admin-inventory" aria-labelledby="admin-inventory-title">
    <div className="admin-products-head"><div><h2 id="admin-inventory-title">{en ? 'Inventory' : 'المخزون'}</h2><p>{en ? 'Local demo balances per purchase option. One unit means one sellable option.' : 'أرصدة محلية تجريبية لكل خيار شراء؛ الوحدة تعني خيارًا واحدًا قابلًا للبيع.'}</p></div><button className="admin-inventory-history-button" type="button" onClick={e => { opener.current = e.currentTarget; setTarget(allRows[0] ?? null); setMode('history'); setHistoryProduct('all'); setHistoryVariant('all'); setHistoryType('all'); setError('') }}>{en ? 'Movement log' : 'سجل الحركات'}</button></div>
    {inventory.unreadable && <p className="admin-error" role="alert">{errorText('migration', en)}</p>}{message && <p className="admin-feedback" role="status">{message}</p>}
    <div className="admin-inventory-summary">{(Object.keys(stateNames) as StockState[]).map(s => <div key={s}><strong>{counts[s]}</strong><span>{en ? stateNames[s][1] : stateNames[s][0]} · {en ? 'options' : 'خيارات'}</span></div>)}</div>
    <div className="admin-filters admin-inventory-filters"><label>{en ? 'Search' : 'بحث'}<input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder={en ? 'Product, option, or SKU' : 'المنتج أو الخيار أو SKU'} /></label><label>{en ? 'Product type' : 'نوع المنتج'}<select value={kind} onChange={e => setKind(e.target.value)}><option value="all">{en ? 'All types' : 'كل الأنواع'}</option>{kinds.map(k => <option key={k.id} value={k.id}>{en ? kindEn[k.id] : k.label}</option>)}</select></label><label>{en ? 'Stock status' : 'حالة المخزون'}<select value={state} onChange={e => setState(e.target.value)}><option value="all">{en ? 'All statuses' : 'كل الحالات'}</option>{(Object.keys(stateNames) as StockState[]).map(s => <option key={s} value={s}>{en ? stateNames[s][1] : stateNames[s][0]}</option>)}</select></label><label className="admin-inventory-check"><input type="checkbox" checked={includeHidden} onChange={e => setIncludeHidden(e.target.checked)} />{en ? 'Show archived and disabled' : 'إظهار المؤرشف وغير المفعّل'}</label></div>
    <p className="admin-inventory-count">{en ? `${filtered.length} purchase options` : `${filtered.length} خيار شراء`}</p>
    {visible.length ? <><div className="admin-table-wrap"><table><thead><tr>{[en ? 'Product / option' : 'المنتج / الخيار', en ? 'Status' : 'الحالة', en ? 'Balance' : 'الرصيد', en ? 'Alert threshold' : 'حد التنبيه', en ? 'Stock status' : 'حالة المخزون', en ? 'Last movement' : 'آخر حركة', en ? 'Actions' : 'الإجراءات'].map(h => <th key={h}>{h}</th>)}</tr></thead><tbody>{visible.map(row => { const x = stockFor(inventory, row.product.slug, row.variant.id); const photo = row.product.gallery.find(p => p.primary); return <tr key={`${row.product.slug}/${row.variant.id}`}><td><div className="admin-product-cell">{photo && photoUrl(photo) ? <img src={photoUrl(photo)} alt="" /> : <span className="admin-image-empty" />}<span><strong>{en ? row.product.nameEn : row.product.name}</strong><small>{row.variant.label}{row.variant.sku && <> · <bdi dir="ltr">{row.variant.sku}</bdi></>}</small></span></div></td><td><span>{en ? statusNames[row.product.status][1] : statusNames[row.product.status][0]}</span><br /><span>{row.variant.enabled ? en ? 'Enabled' : 'مفعّل' : en ? 'Disabled' : 'غير مفعّل'}</span></td><td>{numberText(x.quantity, en)}</td><td><button type="button" className="admin-inventory-text-button" onClick={e => openDialog(row, 'threshold', e.currentTarget)}>{numberText(x.threshold, en)}</button></td><td><span className="admin-status">{en ? stateNames[stockState(x.quantity, x.threshold)][1] : stateNames[stockState(x.quantity, x.threshold)][0]}</span></td><td>{dateText(x.lastMovementAt, en)}</td><td><div className="admin-row-actions"><button type="button" onClick={e => openDialog(row, 'movement', e.currentTarget)}>{en ? 'Record movement' : 'تسجيل حركة'}</button><button type="button" onClick={e => openDialog(row, 'history', e.currentTarget)}>{en ? 'View log' : 'عرض السجل'}</button><Link to={`${base}/${row.product.slug}/edit`}>{en ? 'Edit product' : 'تحرير المنتج'}</Link></div></td></tr> })}</tbody></table></div><nav className="admin-pages" aria-label={en ? 'Inventory pages' : 'صفحات المخزون'}><button disabled={page <= 1} onClick={() => setPage(p => p - 1)}>{en ? 'Previous' : 'السابق'}</button><span>{Math.min(page, pages)} / {pages}</span><button disabled={page >= pages} onClick={() => setPage(p => p + 1)}>{en ? 'Next' : 'التالي'}</button></nav></> : <div className="admin-empty"><p>{en ? 'No options match these filters.' : 'لا توجد خيارات تطابق البحث والفلاتر.'}</p><button type="button" onClick={reset}>{en ? 'Reset filters' : 'إعادة ضبط الفلاتر'}</button></div>}
    <dialog ref={dialog} className="admin-confirm admin-inventory-dialog" aria-labelledby="inventory-dialog-title" onCancel={e => { if (busyRef.current) e.preventDefault() }} onClose={() => { setTarget(null); opener.current?.focus() }}><div className="admin-inventory-dialog-head"><h3 id="inventory-dialog-title">{mode === 'movement' ? en ? 'Record stock movement' : 'تسجيل حركة مخزون' : mode === 'threshold' ? en ? 'Low stock alert' : 'حد تنبيه المخزون' : en ? 'Movement log' : 'سجل الحركات'}</h3><button type="button" onClick={close} aria-label={en ? 'Close' : 'إغلاق'}>×</button></div>
      {mode !== 'history' && target && <p><strong>{en ? target.product.nameEn : target.product.name}</strong> · {target.variant.label}{target.variant.sku && <> · <bdi dir="ltr">{target.variant.sku}</bdi></>}</p>}
      {mode === 'movement' && target && <div className="admin-inventory-form"><p className="admin-form-note">{en ? 'Local demo operation. No order or stock reservation is created.' : 'عملية محلية تجريبية، لا تنشئ طلبًا ولا تحجز مخزونًا.'}</p><label>{en ? 'Movement type' : 'نوع الحركة'}<select value={movementType} onChange={e => { setMovementType(e.target.value as MovementType); setError('') }}>{(Object.keys(typeNames) as MovementType[]).map(type => <option key={type} value={type} disabled={type === 'opening' ? expected !== null : expected === null}>{en ? typeNames[type][1] : typeNames[type][0]}</option>)}</select></label><label>{movementType === 'adjust' ? en ? 'Actual balance' : 'الرصيد الفعلي' : en ? 'Units' : 'عدد الوحدات'}<input type="number" min={movementType === 'opening' || movementType === 'adjust' ? 0 : 1} step="1" value={amount} onChange={e => setAmount(e.target.value)} /></label><label>{en ? 'Reason (required)' : 'السبب (إلزامي)'}<textarea value={reason} onChange={e => setReason(e.target.value)} rows={3} /></label><div className="admin-inventory-preview"><span>{en ? 'Before' : 'قبل'}: {numberText(expected, en)}</span><span>{en ? 'Change' : 'التغيير'}: {preview && typeof preview !== 'string' ? `${preview.change > 0 ? '+' : ''}${preview.change}` : '—'}</span><span>{en ? 'After' : 'بعد'}: {preview && typeof preview !== 'string' ? preview.next : '—'}</span></div>{error && <p className="admin-error" role="alert">{error}</p>}<div className="admin-form-actions"><button type="button" onClick={close} disabled={busy}>{en ? 'Cancel' : 'إلغاء'}</button><button type="button" className="admin-primary" onClick={saveMovement} disabled={busy || !preview || typeof preview === 'string'}>{en ? 'Confirm movement' : 'تأكيد الحركة'}</button></div></div>}
      {mode === 'threshold' && target && <div className="admin-inventory-form"><p className="admin-form-note">{en ? 'Leave blank for no low stock alert. Zero is a valid threshold.' : 'اتركه فارغًا دون حد تنبيه. الصفر قيمة صالحة.'}</p><label>{en ? 'Alert threshold (units)' : 'حد التنبيه (وحدات)'}<input type="number" min="0" step="1" value={threshold} onChange={e => setThreshold(e.target.value)} /></label>{error && <p className="admin-error" role="alert">{error}</p>}<div className="admin-form-actions"><button type="button" onClick={close} disabled={busy}>{en ? 'Cancel' : 'إلغاء'}</button><button type="button" className="admin-primary" onClick={saveThreshold} disabled={busy}>{en ? 'Save threshold' : 'حفظ الحد'}</button></div></div>}
      {mode === 'history' && <div className="admin-inventory-history"><p className="admin-form-note">{en ? 'Local demo movements are read only. Correct errors with a new adjustment.' : 'الحركات المحلية التجريبية للقراءة فقط. صحّح الخطأ بتسوية جديدة مع سبب.'}</p><div className="admin-inventory-history-filters"><label>{en ? 'Product' : 'المنتج'}<select value={historyProduct} onChange={e => { setHistoryProduct(e.target.value); setHistoryVariant('all') }}><option value="all">{en ? 'All products' : 'كل المنتجات'}</option>{products.map(p => <option key={p.slug} value={p.slug}>{en ? p.nameEn : p.name}</option>)}</select></label><label>{en ? 'Option' : 'الخيار'}<select value={historyVariant} onChange={e => setHistoryVariant(e.target.value)}><option value="all">{en ? 'All options' : 'كل الخيارات'}</option>{allRows.filter(r => historyProduct === 'all' || r.product.slug === historyProduct).map(r => <option key={`${r.product.slug}/${r.variant.id}`} value={r.variant.id}>{en ? r.product.nameEn : r.product.name} · {r.variant.label}</option>)}</select></label><label>{en ? 'Type' : 'النوع'}<select value={historyType} onChange={e => setHistoryType(e.target.value)}><option value="all">{en ? 'All types' : 'كل الأنواع'}</option>{(Object.keys(typeNames) as MovementType[]).map(t => <option value={t} key={t}>{en ? typeNames[t][1] : typeNames[t][0]}</option>)}</select></label><label>{en ? 'From' : 'من'}<input type="date" value={from} onChange={e => setFrom(e.target.value)} /></label><label>{en ? 'To' : 'إلى'}<input type="date" value={to} onChange={e => setTo(e.target.value)} /></label></div>{history.length ? <ol>{history.map(x => <li key={x.id}><strong>{en ? typeNames[x.type][1] : typeNames[x.type][0]}</strong><span>{x.productName} · {x.variantLabel}{x.sku && ` · ${x.sku}`}</span><span>{numberText(x.previousQuantity, en)} → {x.change > 0 ? '+' : ''}{x.change} → {x.newQuantity}</span><span>{x.reason}</span><small>{dateText(x.createdAt, en)} · {en ? 'Local demo' : 'عملية محلية تجريبية'}</small></li>)}</ol> : <p>{en ? 'No movements match these filters.' : 'لا توجد حركات تطابق هذه الفلاتر.'}</p>}</div>}
    </dialog>
  </section>
}
