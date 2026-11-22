import { useSyncExternalStore } from 'react'
import type { ManagedProduct } from '../thetia/catalogStore'

export type OrderStatus = 'pending' | 'confirmed' | 'shipped' | 'delivered' | 'cancelled'
export type PaymentStatus = 'unpaid' | 'pending' | 'paid_demo'
export type OrderItemKind = 'standard' | 'refill' | 'blend'
export interface OrderLine { id: string; kind: OrderItemKind; productId: string | null; variantId: string | null; nameAr: string; nameEn: string; optionLabel: string; sku: string; unitMinor: number; quantity: number; totalMinor: number }
export interface OrderEvent { id: string; from: OrderStatus; to: OrderStatus; at: string; note: string; localDemo: true }
export interface InternalNote { id: string; text: string; at: string; localDemo: true }
export interface DemoOrder { id: string; displayNumber: string; createdAt: string; updatedAt: string; status: OrderStatus; currency: 'ILS'; customer: { name: string; phone: string; email: string }; shipping: { city: string; street: string; details: string }; lines: OrderLine[]; subtotalMinor: number; discountMinor: number; shippingMinor: number | null; totalMinor: number | null; paymentStatus: PaymentStatus; events: OrderEvent[]; notes: InternalNote[]; demo: true }
export interface OrdersSnapshot { orders: DemoOrder[]; samplesLoaded: boolean; unreadable: boolean }
export type OrderError = 'migration' | 'storage' | 'duplicate' | 'stale' | 'missing' | 'transition' | 'reason' | 'note' | 'catalog-empty' | null
const key = 'thetia-admin-orders-v1'
const statuses: OrderStatus[] = ['pending', 'confirmed', 'shipped', 'delivered', 'cancelled']
const payments: PaymentStatus[] = ['unpaid', 'pending', 'paid_demo']
const kinds: OrderItemKind[] = ['standard', 'refill', 'blend']
const empty = (): OrdersSnapshot => ({ orders: [], samplesLoaded: false, unreadable: false })
const moneyInt = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0
export const nextStatuses: Record<OrderStatus, OrderStatus[]> = { pending: ['confirmed', 'cancelled'], confirmed: ['shipped', 'cancelled'], shipped: ['delivered'], delivered: [], cancelled: [] }
export const orderTotal = (lines: OrderLine[], discountMinor: number, shippingMinor: number | null) => {
  const subtotalMinor = lines.reduce((sum, line) => sum + line.totalMinor, 0)
  if (!moneyInt(subtotalMinor) || !moneyInt(discountMinor) || discountMinor > subtotalMinor || (shippingMinor !== null && !moneyInt(shippingMinor))) return null
  const totalMinor = shippingMinor === null ? null : subtotalMinor - discountMinor + shippingMinor
  return totalMinor !== null && !moneyInt(totalMinor) ? null : { subtotalMinor, totalMinor }
}
export const formatMinor = (amount: number | null, locale: 'ar' | 'en') => amount === null ? locale === 'ar' ? 'غير معروف' : 'Unknown' : new Intl.NumberFormat(locale === 'ar' ? 'ar-PS' : 'en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amount / 100) + ' ILS'
const validLine = (x: OrderLine) => x && typeof x.id === 'string' && kinds.includes(x.kind) && (x.productId === null || typeof x.productId === 'string') && (x.variantId === null || typeof x.variantId === 'string') && typeof x.nameAr === 'string' && typeof x.nameEn === 'string' && typeof x.optionLabel === 'string' && typeof x.sku === 'string' && moneyInt(x.unitMinor) && moneyInt(x.quantity) && x.quantity > 0 && moneyInt(x.totalMinor) && x.totalMinor === x.unitMinor * x.quantity
const validEvent = (x: OrderEvent) => x && typeof x.id === 'string' && statuses.includes(x.from) && statuses.includes(x.to) && nextStatuses[x.from].includes(x.to) && typeof x.at === 'string' && typeof x.note === 'string' && x.localDemo === true
const validNote = (x: InternalNote) => x && typeof x.id === 'string' && typeof x.text === 'string' && !!x.text.trim() && typeof x.at === 'string' && x.localDemo === true
export function validOrder(x: DemoOrder): boolean {
  if (!x || typeof x.id !== 'string' || !/^DEMO-\d{4}$/.test(x.displayNumber) || typeof x.createdAt !== 'string' || typeof x.updatedAt !== 'string' || !statuses.includes(x.status) || x.currency !== 'ILS' || x.demo !== true) return false
  if (!x.customer || typeof x.customer.name !== 'string' || typeof x.customer.phone !== 'string' || typeof x.customer.email !== 'string' || !x.shipping || typeof x.shipping.city !== 'string' || typeof x.shipping.street !== 'string' || typeof x.shipping.details !== 'string') return false
  if (!Array.isArray(x.lines) || !x.lines.length || !x.lines.every(validLine) || new Set(x.lines.map(line => line.id)).size !== x.lines.length) return false
  const sums = orderTotal(x.lines, x.discountMinor, x.shippingMinor)
  if (!sums || x.subtotalMinor !== sums.subtotalMinor || x.totalMinor !== sums.totalMinor || !payments.includes(x.paymentStatus)) return false
  if (!Array.isArray(x.events) || !x.events.every(validEvent) || new Set(x.events.map(e => e.id)).size !== x.events.length || !Array.isArray(x.notes) || !x.notes.every(validNote) || new Set(x.notes.map(n => n.id)).size !== x.notes.length) return false
  let status: OrderStatus = 'pending'
  for (const event of x.events) { if (event.from !== status) return false; status = event.to }
  return status === x.status
}
export function parseOrders(raw: string | null): OrdersSnapshot {
  if (raw === null) return empty()
  try {
    const data = JSON.parse(raw)
    if (data?.version === 1 && typeof data.samplesLoaded === 'boolean' && Array.isArray(data.orders) && data.orders.every(validOrder) && new Set(data.orders.map((o: DemoOrder) => o.id)).size === data.orders.length && new Set(data.orders.map((o: DemoOrder) => o.displayNumber)).size === data.orders.length) return { orders: data.orders, samplesLoaded: data.samplesLoaded, unreadable: false }
  } catch { /* preserve unreadable raw data */ }
  return { ...empty(), unreadable: true }
}
export function buildDemoOrders(products: ManagedProduct[], now = new Date()): DemoOrder[] {
  const candidates = products.filter(p => p.status === 'published').flatMap(p => p.variants.filter(v => v.enabled && v.price >= 0 && Number.isSafeInteger(Math.round(v.price * 100))).map(v => ({ p, v })))
  if (!candidates.length) return []
  const targetStatuses: OrderStatus[] = ['pending', 'confirmed', 'shipped', 'delivered', 'cancelled']
  const paymentStatuses: PaymentStatus[] = ['unpaid', 'pending', 'unpaid', 'paid_demo', 'unpaid']
  return targetStatuses.map((status, index) => {
    const { p, v } = candidates[index % candidates.length]
    const sequence: OrderStatus[] = status === 'cancelled' ? ['pending', 'cancelled'] : targetStatuses.slice(0, Math.min(index + 1, 4))
    const created = new Date(now.getTime() - (5 - index) * 86400000)
    const createdAt = created.toISOString()
    const events: OrderEvent[] = sequence.slice(1).map((to, step) => ({ id: `demo-${index + 1}-event-${step + 1}`, from: sequence[step], to, at: new Date(created.getTime() + (step + 1) * 3600000).toISOString(), note: to === 'cancelled' ? 'إلغاء تجريبي لطلب عينة' : '', localDemo: true }))
    const unitMinor = Math.round(v.price * 100)
    const quantity = index === 1 ? 2 : 1
    const line: OrderLine = { id: `demo-${index + 1}-line-1`, kind: 'standard', productId: p.slug, variantId: v.id, nameAr: p.name, nameEn: p.nameEn, optionLabel: v.label, sku: v.sku, unitMinor, quantity, totalMinor: unitMinor * quantity }
    const discountMinor = index === 1 ? Math.min(250, line.totalMinor) : 0
    const shippingMinor = index === 4 ? null : 1500
    const sums = orderTotal([line], discountMinor, shippingMinor)!
    return { id: `demo-order-${String(index + 1).padStart(4, '0')}`, displayNumber: `DEMO-${String(index + 1).padStart(4, '0')}`, createdAt, updatedAt: events.at(-1)?.at ?? createdAt, status, currency: 'ILS', customer: { name: `عميل تجريبي ${index + 1}`, phone: `00000000${String(index + 1).padStart(2, '0')}`, email: `demo${index + 1}@example.com` }, shipping: { city: `مدينة تجريبية ${index + 1}`, street: `شارع تجريبي ${index + 1}`, details: 'عنوان وهمي للعرض فقط' }, lines: [line], subtotalMinor: sums.subtotalMinor, discountMinor, shippingMinor, totalMinor: sums.totalMinor, paymentStatus: paymentStatuses[index], events, notes: [], demo: true }
  })
}
export function createOrderService(storage: Pick<Storage, 'getItem' | 'setItem'>) {
  const read = () => { try { return parseOrders(storage.getItem(key)) } catch { return { ...empty(), unreadable: true } } }
  let snapshot = read()
  const listeners = new Set<() => void>()
  const emit = () => listeners.forEach(fn => fn())
  const refresh = () => { snapshot = read(); emit() }
  const write = (next: OrdersSnapshot): OrderError => { try { storage.setItem(key, JSON.stringify({ version: 1, orders: next.orders, samplesLoaded: next.samplesLoaded })) } catch { return 'storage' }; snapshot = next; emit(); return null }
  const loadSamples = (products: ManagedProduct[]): OrderError => {
    const latest = read(); if (latest.unreadable) return 'migration'; if (latest.samplesLoaded) return 'duplicate'
    const examples = buildDemoOrders(products); if (!examples.length) return 'catalog-empty'
    return write({ ...latest, orders: [...latest.orders, ...examples.filter(x => !latest.orders.some(y => y.id === x.id || y.displayNumber === x.displayNumber))], samplesLoaded: true })
  }
  const transition = (id: string, actionId: string, expectedStatus: OrderStatus, next: OrderStatus, note: string): OrderError => {
    const latest = read(); if (latest.unreadable) return 'migration'
    const order = latest.orders.find(x => x.id === id); if (!order) return 'missing'
    if (order.events.some(x => x.id === actionId)) return 'duplicate'
    if (order.status !== expectedStatus) { snapshot = latest; emit(); return 'stale' }
    if (!nextStatuses[order.status].includes(next)) return 'transition'
    if (next === 'cancelled' && !note.trim()) return 'reason'
    const at = new Date().toISOString()
    const event: OrderEvent = { id: actionId, from: order.status, to: next, at, note: note.trim(), localDemo: true }
    const changed: DemoOrder = { ...order, status: next, updatedAt: at, events: [...order.events, event] }
    return write({ ...latest, orders: latest.orders.map(x => x.id === id ? changed : x) })
  }
  const addNote = (id: string, noteId: string, text: string): OrderError => {
    const latest = read(); if (latest.unreadable) return 'migration'
    const order = latest.orders.find(x => x.id === id); if (!order) return 'missing'
    if (order.notes.some(x => x.id === noteId)) return 'duplicate'
    if (!text.trim()) return 'note'
    const at = new Date().toISOString()
    const changed: DemoOrder = { ...order, updatedAt: at, notes: [...order.notes, { id: noteId, text: text.trim(), at, localDemo: true }] }
    return write({ ...latest, orders: latest.orders.map(x => x.id === id ? changed : x) })
  }
  return { getSnapshot: () => snapshot, subscribe: (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn) } }, refresh, loadSamples, transition, addNote }
}
const unavailableStorage: Pick<Storage, 'getItem' | 'setItem'> = { getItem: () => null, setItem: () => { throw Error('storage unavailable') } }
export const orderService = createOrderService(typeof localStorage === 'undefined' ? unavailableStorage : localStorage)
if (typeof window !== 'undefined') window.addEventListener('storage', event => { if (event.key === key) orderService.refresh() })
export const useOrders = () => useSyncExternalStore(orderService.subscribe, orderService.getSnapshot, orderService.getSnapshot)
