import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { photoUrl, useProducts } from '../thetia/catalogStore'
import { formatMinor, nextStatuses, orderService, useOrders, type OrderStatus } from './orderStore'
import { orderDate, orderError, paymentLabel, statusLabel } from './orderUi'
import OrderStatusBadge from './OrderStatusBadge'

export default function AdminOrderDetail() {
  const location = useLocation()
  const en = location.pathname.startsWith('/en/')
  const base = en ? '/en/admin/orders' : '/admin/orders'
  const back = `${base}${location.search}`
  const { orderId = '' } = useParams()
  const order = useOrders().orders.find(x => x.id === orderId)
  const products = useProducts()
  const [action, setAction] = useState<{ next: OrderStatus; expected: OrderStatus } | null>(null)
  const [reason, setReason] = useState('')
  const [noteText, setNoteText] = useState('')
  const [error, setError] = useState('')
  const [noteError, setNoteError] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)
  const actionId = useRef('')
  const noteId = useRef('')
  const dialog = useRef<HTMLDialogElement>(null)
  const opener = useRef<HTMLButtonElement>(null)
  useEffect(() => { if (action && !dialog.current?.open) dialog.current?.showModal(); if (!action && dialog.current?.open) dialog.current.close() }, [action])
  if (!order) return <section className="admin-panel"><h2>{en ? 'Order not found' : 'الطلب غير موجود'}</h2><p>{en ? 'The address may be incorrect or local demo data may not have been loaded.' : 'قد يكون الرابط غير صحيح أو لم تُحمّل البيانات التجريبية المحلية.'}</p><Link className="admin-primary" to={back}>{en ? 'Back to orders' : 'العودة إلى الطلبات'}</Link></section>
  const openAction = (next: OrderStatus, button: HTMLButtonElement) => { opener.current = button; actionId.current = crypto.randomUUID(); setReason(''); setError(''); setAction({ next, expected: order.status }) }
  const close = () => { if (!busyRef.current) setAction(null) }
  const confirm = () => {
    if (!action || busyRef.current) return
    busyRef.current = true; setBusy(true); setError('')
    const issue = orderService.transition(order.id, actionId.current, action.expected, action.next, reason)
    busyRef.current = false; setBusy(false)
    if (issue) { if (issue === 'stale') { setAction(null); setMessage(orderError(issue, en)) } else setError(orderError(issue, en)); return }
    setAction(null); setMessage(en ? 'Local demo status updated.' : 'تم تحديث الحالة محليًا للتجربة.')
  }
  const saveNote = () => {
    if (busyRef.current) return
    if (!noteId.current) noteId.current = crypto.randomUUID()
    busyRef.current = true; setNoteError('')
    const issue = orderService.addNote(order.id, noteId.current, noteText)
    busyRef.current = false
    if (issue) { setNoteError(orderError(issue, en)); return }
    noteId.current = ''; setNoteText(''); setMessage(en ? 'Internal note saved locally.' : 'تم حفظ الملاحظة الداخلية محليًا.')
  }
  const label = (status: OrderStatus) => statusLabel[status][en ? 1 : 0]
  return <section className="admin-order-detail" aria-labelledby="admin-order-title"><Link className="admin-order-back" to={back}>← {en ? 'Back to orders' : 'العودة إلى الطلبات'}</Link><div className="admin-products-head"><div><p className="admin-order-demo">{en ? 'LOCAL DEMO ORDER' : 'طلب محلي تجريبي'}</p><h2 id="admin-order-title" dir="ltr">{order.displayNumber}</h2><p>{en ? 'Created' : 'أُنشئ'}: {orderDate(order.createdAt, en)} · {en ? 'Updated' : 'آخر تحديث'}: {orderDate(order.updatedAt, en)}</p></div><OrderStatusBadge status={order.status} en={en} /></div>
    <p className="admin-form-note">{en ? 'Administrative simulation only. Status changes do not charge payment, send messages, reserve stock, or create shipments.' : 'محاكاة إدارية فقط؛ تغيير الحالة لا يحصّل دفعًا ولا يرسل إشعارات ولا يحجز مخزونًا أو ينشئ شحنة.'}</p>
    {message && <p className="admin-feedback" role="status">{message}</p>}
    <div className="admin-order-columns"><div className="admin-order-main"><section className="admin-order-card"><h3>{en ? 'Items at order time' : 'المنتجات وقت إنشاء الطلب'}</h3>{order.lines.map(line => { const product = products.find(x => x.slug === line.productId); const photo = product?.gallery.find(x => x.primary); const src = photo && photoUrl(photo); return <div className="admin-order-line" key={line.id}>{src ? <img src={src} alt="" /> : <span className="admin-image-empty" aria-hidden="true" />}<div><strong>{en ? line.nameEn || line.nameAr : line.nameAr || line.nameEn}</strong><small>{line.optionLabel}{line.sku && <> · <bdi dir="ltr">{line.sku}</bdi></>}</small><small>{line.kind === 'refill' ? en ? 'Refill' : 'تعبئة' : line.kind === 'blend' ? en ? 'Blend' : 'خلطة' : en ? 'Standard option' : 'خيار شراء'}</small></div><div className="admin-order-line-money"><span>{line.quantity} × {formatMinor(line.unitMinor, en ? 'en' : 'ar')}</span><strong>{formatMinor(line.totalMinor, en ? 'en' : 'ar')}</strong></div></div> })}</section>
      <section className="admin-order-card"><h3>{en ? 'Status history' : 'سجل الحالات'}</h3><ol className="admin-order-history"><li><strong>{label('pending')}</strong><span>{orderDate(order.createdAt, en)}</span><small>{en ? 'Demo order created' : 'إنشاء طلب تجريبي'}</small></li>{order.events.map(event => <li key={event.id}><strong>{label(event.from)} → {label(event.to)}</strong><span>{orderDate(event.at, en)}</span>{event.note && <p>{event.note}</p>}<small>{en ? 'Local demo action' : 'إجراء محلي تجريبي'}</small></li>)}</ol></section>
      <section className="admin-order-card"><h3>{en ? 'Internal notes' : 'ملاحظات إدارية داخلية'}</h3><p className="admin-form-note">{en ? 'Visible here only. Plain text; not shown to customers.' : 'تظهر هنا فقط، كنص عادي لا يُعرض للعملاء.'}</p>{order.notes.length ? <ol className="admin-order-notes">{order.notes.map(note => <li key={note.id}><p>{note.text}</p><small>{orderDate(note.at, en)} · {en ? 'Local demo' : 'محلي تجريبي'}</small></li>)}</ol> : <p className="admin-form-note">{en ? 'No notes yet.' : 'لا توجد ملاحظات.'}</p>}<label className="admin-order-note-field">{en ? 'Add internal note' : 'إضافة ملاحظة داخلية'}<textarea value={noteText} onChange={e => { setNoteText(e.target.value); noteId.current = '' }} rows={3} /></label>{noteError && <p className="admin-error" role="alert">{noteError}</p>}<button className="admin-order-secondary" type="button" onClick={saveNote}>{en ? 'Save note' : 'حفظ الملاحظة'}</button></section></div>
      <aside className="admin-order-side"><section className="admin-order-card"><h3>{en ? 'Customer and shipping' : 'العميل والشحن'}</h3><dl><dt>{en ? 'Name' : 'الاسم'}</dt><dd>{order.customer.name}</dd><dt>{en ? 'Phone' : 'الهاتف'}</dt><dd dir="ltr">{order.customer.phone}</dd>{order.customer.email && <><dt>{en ? 'Email' : 'البريد'}</dt><dd dir="ltr">{order.customer.email}</dd></>}<dt>{en ? 'City' : 'المدينة'}</dt><dd>{order.shipping.city}</dd><dt>{en ? 'Street' : 'الشارع'}</dt><dd>{order.shipping.street}</dd>{order.shipping.details && <><dt>{en ? 'Details' : 'التفاصيل'}</dt><dd>{order.shipping.details}</dd></>}</dl></section>
      <section className="admin-order-card"><h3>{en ? 'Amounts and payment' : 'المبالغ والدفع'}</h3><dl><dt>{en ? 'Items subtotal' : 'مجموع المنتجات'}</dt><dd>{formatMinor(order.subtotalMinor, en ? 'en' : 'ar')}</dd><dt>{en ? 'Discount' : 'الخصم'}</dt><dd>{formatMinor(order.discountMinor, en ? 'en' : 'ar')}</dd><dt>{en ? 'Shipping' : 'الشحن'}</dt><dd>{order.shippingMinor === null ? en ? 'Unknown' : 'غير معروف' : formatMinor(order.shippingMinor, en ? 'en' : 'ar')}</dd><dt>{en ? 'Final total' : 'الإجمالي النهائي'}</dt><dd><strong>{order.totalMinor === null ? en ? 'Not final' : 'غير نهائي' : formatMinor(order.totalMinor, en ? 'en' : 'ar')}</strong></dd><dt>{en ? 'Payment status' : 'حالة الدفع'}</dt><dd>{paymentLabel[order.paymentStatus][en ? 1 : 0]} · {en ? 'read only' : 'للقراءة فقط'}</dd></dl></section>
      <section className="admin-order-card"><h3>{en ? 'Available actions' : 'الإجراءات المتاحة'}</h3>{nextStatuses[order.status].length ? <div className="admin-order-actions">{nextStatuses[order.status].map(next => <button key={next} type="button" onClick={e => openAction(next, e.currentTarget)}>{next === 'confirmed' ? en ? 'Confirm order' : 'تأكيد الطلب' : next === 'shipped' ? en ? 'Mark shipped' : 'تسجيل الشحن' : next === 'delivered' ? en ? 'Mark delivered' : 'تسجيل التسليم' : en ? 'Cancel order' : 'إلغاء الطلب'}</button>)}</div> : <p className="admin-form-note">{en ? 'This status is final in this demo.' : 'هذه الحالة نهائية في هذه المرحلة.'}</p>}</section></aside></div>
    <dialog ref={dialog} className="admin-confirm admin-order-confirm" aria-labelledby="admin-order-confirm-title" onCancel={e => { if (busyRef.current) e.preventDefault() }} onClose={() => { setAction(null); opener.current?.focus() }}><h3 id="admin-order-confirm-title">{en ? `Change status to ${action ? label(action.next) : ''}?` : `تغيير الحالة إلى ${action ? label(action.next) : ''}؟`}</h3><p>{en ? 'Local demo action. No stock or payment change.' : 'إجراء محلي تجريبي لا يغيّر المخزون أو الدفع.'}</p><label>{action?.next === 'cancelled' ? en ? 'Cancellation reason (required)' : 'سبب الإلغاء (إلزامي)' : en ? 'Optional note' : 'ملاحظة اختيارية'}<textarea value={reason} onChange={e => setReason(e.target.value)} rows={3} /></label>{error && <p className="admin-error" role="alert">{error}</p>}<div><button type="button" onClick={close} disabled={busy}>{en ? 'Back' : 'رجوع'}</button><button type="button" className="admin-primary" disabled={busy || action?.next === 'cancelled' && !reason.trim()} onClick={confirm}>{en ? 'Confirm change' : 'تأكيد التغيير'}</button></div></dialog>
  </section>
}
