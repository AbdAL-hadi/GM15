import { useMemo, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { useProducts } from '../thetia/catalogStore'
import { formatMinor, orderService, useOrders, type OrderStatus, type PaymentStatus } from './orderStore'
import { orderDate, orderError, paymentLabel, statusLabel } from './orderUi'
import OrderStatusBadge from './OrderStatusBadge'

const perPage = 8
export default function AdminOrders() {
  const en = useLocation().pathname.startsWith('/en/')
  const base = en ? '/en/admin/orders' : '/admin/orders'
  const products = useProducts()
  const snapshot = useOrders()
  const [params, setParams] = useSearchParams()
  const query = params.get('q') ?? ''
  const status = params.get('status') ?? 'all'
  const payment = params.get('payment') ?? 'all'
  const from = params.get('from') ?? ''
  const to = params.get('to') ?? ''
  const sort = params.get('sort') ?? 'newest'
  const page = Math.max(1, Number(params.get('page')) || 1)
  const [message, setMessage] = useState('')
  const update = (name: string, value: string) => { const next = new URLSearchParams(params); if (value && value !== 'all' && !(name === 'sort' && value === 'newest')) next.set(name, value); else next.delete(name); if (name !== 'page') next.delete('page'); setParams(next, { replace: true }) }
  const reset = () => setParams({}, { replace: true })
  const filtered = useMemo(() => snapshot.orders.filter(order => {
    const text = `${order.displayNumber} ${order.customer.name} ${order.customer.phone} ${order.customer.email}`.toLocaleLowerCase()
    return text.includes(query.trim().toLocaleLowerCase()) && (status === 'all' || order.status === status) && (payment === 'all' || order.paymentStatus === payment) && (!from || order.createdAt.slice(0, 10) >= from) && (!to || order.createdAt.slice(0, 10) <= to)
  }).sort((a, b) => sort === 'oldest' ? a.createdAt.localeCompare(b.createdAt) : sort === 'total' ? (b.totalMinor ?? -1) - (a.totalMinor ?? -1) || b.createdAt.localeCompare(a.createdAt) : b.createdAt.localeCompare(a.createdAt)), [snapshot.orders, query, status, payment, from, to, sort])
  const pages = Math.max(1, Math.ceil(filtered.length / perPage))
  const currentPage = Math.min(page, pages)
  const shown = filtered.slice((currentPage - 1) * perPage, currentPage * perPage)
  const load = () => { const result = orderService.loadSamples(products); setMessage(orderError(result, en)) }
  return <section className="admin-orders" aria-labelledby="admin-orders-title"><div className="admin-products-head"><div><h2 id="admin-orders-title">{en ? 'Orders' : 'الطلبات'}</h2><p>{en ? `${filtered.length} results · dates use UTC` : `${filtered.length} نتيجة · حدود التاريخ بتوقيت UTC`}</p></div>{!snapshot.samplesLoaded && !snapshot.unreadable && <button type="button" className="admin-primary" onClick={load}>{en ? 'Load demo orders' : 'تحميل طلبات تجريبية'}</button>}</div>
    <p className="admin-form-note">{en ? 'Local demo only. Inventory, payment and shipping operations are not connected.' : 'عرض إداري محلي تجريبي؛ المخزون والدفع والشحن غير مربوطين تشغيليًا.'}</p>
    {snapshot.unreadable && <p className="admin-error" role="alert">{orderError('migration', en)}</p>}{message && <p className="admin-error" role="alert">{message}</p>}
    {!snapshot.orders.length ? <div className="admin-empty"><p>{snapshot.unreadable ? en ? 'Stored orders are unreadable. Loading samples is disabled to preserve them.' : 'الطلبات المحفوظة غير قابلة للقراءة؛ تعطل تحميل العينات للحفاظ عليها.' : en ? 'No orders yet. Load demo orders to explore this screen.' : 'لا توجد طلبات بعد. حمّل العينات التجريبية لاستكشاف الصفحة.'}</p></div> : <><div className="admin-order-filters"><label>{en ? 'Search' : 'بحث'}<input type="search" value={query} onChange={e => update('q', e.target.value)} placeholder={en ? 'Number, customer, phone or email' : 'الرقم أو العميل أو الهاتف أو البريد'} /></label><label>{en ? 'Order status' : 'حالة الطلب'}<select value={status} onChange={e => update('status', e.target.value)}><option value="all">{en ? 'All statuses' : 'كل الحالات'}</option>{(Object.keys(statusLabel) as OrderStatus[]).map(x => <option key={x} value={x}>{statusLabel[x][en ? 1 : 0]}</option>)}</select></label><label>{en ? 'Payment status' : 'حالة الدفع'}<select value={payment} onChange={e => update('payment', e.target.value)}><option value="all">{en ? 'All payments' : 'كل حالات الدفع'}</option>{(Object.keys(paymentLabel) as PaymentStatus[]).map(x => <option key={x} value={x}>{paymentLabel[x][en ? 1 : 0]}</option>)}</select></label><label>{en ? 'From (UTC)' : 'من (UTC)'}<input type="date" value={from} onChange={e => update('from', e.target.value)} /></label><label>{en ? 'To (UTC)' : 'إلى (UTC)'}<input type="date" value={to} onChange={e => update('to', e.target.value)} /></label><label>{en ? 'Sort' : 'الترتيب'}<select value={sort} onChange={e => update('sort', e.target.value)}><option value="newest">{en ? 'Newest' : 'الأحدث'}</option><option value="oldest">{en ? 'Oldest' : 'الأقدم'}</option><option value="total">{en ? 'Highest total' : 'الأعلى إجمالًا'}</option></select></label></div>
    {shown.length ? <><div className="admin-table-wrap admin-order-table"><table><thead><tr>{[en ? 'Order' : 'الطلب', en ? 'Created' : 'تاريخ الإنشاء', en ? 'Customer / city' : 'العميل / المدينة', en ? 'Units' : 'الوحدات', en ? 'Total' : 'الإجمالي', en ? 'Order status' : 'حالة الطلب', en ? 'Payment' : 'الدفع', en ? 'Details' : 'التفاصيل'].map(x => <th key={x}>{x}</th>)}</tr></thead><tbody>{shown.map(order => <tr key={order.id}><td><strong dir="ltr">{order.displayNumber}</strong><small className="admin-order-demo">{en ? 'Demo' : 'تجريبي'}</small></td><td>{orderDate(order.createdAt, en)}</td><td>{order.customer.name}<small>{order.shipping.city}</small></td><td>{order.lines.reduce((sum, line) => sum + line.quantity, 0)} {en ? 'units' : 'وحدات'}</td><td>{order.totalMinor === null ? en ? 'Not final — shipping unknown' : 'غير نهائي — الشحن غير معروف' : formatMinor(order.totalMinor, en ? 'en' : 'ar')}</td><td><OrderStatusBadge status={order.status} en={en} /></td><td>{paymentLabel[order.paymentStatus][en ? 1 : 0]}</td><td><Link className="admin-order-link" to={`${base}/${order.id}${params.toString() ? `?${params}` : ''}`}>{en ? 'Open details' : 'فتح التفاصيل'}</Link></td></tr>)}</tbody></table></div><nav className="admin-pages" aria-label={en ? 'Order pages' : 'صفحات الطلبات'}><button disabled={currentPage <= 1} onClick={() => update('page', String(currentPage - 1))}>{en ? 'Previous' : 'السابق'}</button><span>{currentPage} / {pages}</span><button disabled={currentPage >= pages} onClick={() => update('page', String(currentPage + 1))}>{en ? 'Next' : 'التالي'}</button></nav></> : <div className="admin-empty"><p>{en ? 'No orders match these filters.' : 'لا توجد طلبات تطابق الفلاتر.'}</p><button type="button" onClick={reset}>{en ? 'Reset filters' : 'إعادة ضبط الفلاتر'}</button></div>}</>}
  </section>
}
