import type { DemoOrder, OrderStatus } from './orderStore'
import type { InventorySnapshot, StockState } from '../thetia/inventoryStore'
import { stockFor, stockState } from '../thetia/inventoryStore'
import type { ManagedProduct } from '../thetia/catalogStore'

export type PeriodKind = 'today' | 'last7' | 'last30' | 'all' | 'custom'
export interface PeriodInput { kind: PeriodKind; from?: string; to?: string }
export interface PeriodRange { start: number | null; end: number | null; previousStart: number | null; previousEnd: number | null; label: string; error: string | null }
export interface CurrencyValue { currency: string; productMinor: number; averageMinor: number | null; includedOrders: number; excludedOrders: number }
export interface ProductPerformance { key: string; productId: string | null; variantId: string | null; nameAr: string; nameEn: string; optionLabel: string; currency: string; orders: number; units: number; lineValueMinor: number }
export interface InventoryAlert { productId: string; variantId: string; productAr: string; productEn: string; optionLabel: string; quantity: number | null; threshold: number | null; state: StockState; archived: boolean; disabled: boolean }
export interface SeriesPoint { label: string; orders: number; values: Record<string, number> }
export interface ReportSummary { totalOrders: number; eligibleOrders: number; pendingOrders: number; cancelledOrders: number; statusCounts: Record<OrderStatus, number>; currencies: CurrencyValue[]; excludedReasons: Record<string, number> }
export interface ReportData { period: PeriodRange; summary: ReportSummary; previous: ReportSummary | null; products: ProductPerformance[]; inventory: InventoryAlert[]; inventoryCounts: Record<StockState, number>; recentOrders: DemoOrder[]; orders: DemoOrder[]; series: SeriesPoint[]; granularity: 'day' | 'week' | 'month'; asOf: string }
const day = 86400000
const dateStart = (value: Date) => Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate())
const parseDate = (text: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return null
  const stamp = Date.parse(`${text}T00:00:00.000Z`)
  return Number.isFinite(stamp) && new Date(stamp).toISOString().slice(0, 10) === text ? stamp : null
}
export function resolvePeriod(input: PeriodInput, now = new Date()): PeriodRange {
  const today = dateStart(now)
  if (input.kind === 'all') return { start: null, end: null, previousStart: null, previousEnd: null, label: 'all', error: null }
  let start: number | null = null
  let end = today + day
  if (input.kind === 'today') start = today
  else if (input.kind === 'last7') start = today - 6 * day
  else if (input.kind === 'last30') start = today - 29 * day
  else if (input.kind === 'custom') { start = parseDate(input.from ?? ''); const last = parseDate(input.to ?? ''); if (start === null || last === null || last < start) return { start: null, end: null, previousStart: null, previousEnd: null, label: 'custom', error: 'invalid-period' }; end = last + day }
  else return { start: null, end: null, previousStart: null, previousEnd: null, label: input.kind, error: 'invalid-period' }
  const duration = end - start!
  return { start, end, previousStart: start! - duration, previousEnd: start, label: input.kind === 'custom' ? `${input.from} — ${input.to}` : input.kind, error: null }
}
export const inRange = (createdAt: string, start: number | null, end: number | null) => { const t = Date.parse(createdAt); return Number.isFinite(t) && (start === null || t >= start) && (end === null || t < end) }
export const isEligible = (status: OrderStatus) => status === 'confirmed' || status === 'shipped' || status === 'delivered'
const safeMinor = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0
export function productValue(order: DemoOrder): { value: number; reason: null } | { value: null; reason: string } {
  if (!Array.isArray(order.lines) || !order.lines.length || order.lines.some(line => !safeMinor(line.unitMinor) || !Number.isSafeInteger(line.quantity) || line.quantity <= 0 || !safeMinor(line.totalMinor) || line.totalMinor !== line.unitMinor * line.quantity)) return { value: null, reason: 'invalid-lines' }
  const subtotal = order.lines.reduce((sum, line) => sum + line.totalMinor, 0)
  if (!safeMinor(subtotal) || !safeMinor(order.subtotalMinor) || subtotal !== order.subtotalMinor || !safeMinor(order.discountMinor) || order.discountMinor > subtotal) return { value: null, reason: 'missing-or-invalid-amounts' }
  return { value: subtotal - order.discountMinor, reason: null }
}
function summarize(orders: DemoOrder[]): ReportSummary {
  const statusCounts: Record<OrderStatus, number> = { pending: 0, confirmed: 0, shipped: 0, delivered: 0, cancelled: 0 }
  const currencies = new Map<string, CurrencyValue>()
  const excludedReasons: Record<string, number> = {}
  for (const order of orders) {
    statusCounts[order.status]++
    const group = currencies.get(order.currency) ?? { currency: order.currency, productMinor: 0, averageMinor: null, includedOrders: 0, excludedOrders: 0 }
    currencies.set(order.currency, group)
    if (!isEligible(order.status)) continue
    const result = productValue(order)
    if (result.value === null) { group.excludedOrders++; excludedReasons[result.reason] = (excludedReasons[result.reason] ?? 0) + 1 }
    else { group.productMinor += result.value; group.includedOrders++ }
    currencies.set(order.currency, group)
  }
  for (const value of currencies.values()) value.averageMinor = value.includedOrders ? value.productMinor / value.includedOrders : null
  return { totalOrders: orders.length, eligibleOrders: orders.filter(x => isEligible(x.status)).length, pendingOrders: statusCounts.pending, cancelledOrders: statusCounts.cancelled, statusCounts, currencies: [...currencies.values()].sort((a, b) => a.currency.localeCompare(b.currency)), excludedReasons }
}
function performance(orders: DemoOrder[]): ProductPerformance[] {
  const groups = new Map<string, ProductPerformance & { orderIds: Set<string>; variantIds: Set<string>; optionLabels: Set<string> }>()
  for (const order of orders.filter(x => isEligible(x.status) && productValue(x).value !== null)) for (const line of order.lines) {
    const key = line.productId && line.variantId ? `${order.currency}/${line.productId}` : line.productId ? `${order.currency}/${line.productId}/unknown:${order.id}:${line.id}` : `${order.currency}/historic:${order.id}:${line.id}`
    const row = groups.get(key) ?? { key, productId: line.productId, variantId: line.variantId, nameAr: line.nameAr, nameEn: line.nameEn, optionLabel: line.optionLabel, currency: order.currency, orders: 0, units: 0, lineValueMinor: 0, orderIds: new Set<string>(), variantIds: new Set<string>(), optionLabels: new Set<string>() }
    row.orderIds.add(order.id); if (line.variantId) row.variantIds.add(line.variantId); row.optionLabels.add(line.optionLabel); row.orders = row.orderIds.size; row.units += line.quantity; row.lineValueMinor += line.totalMinor
    groups.set(key, row)
  }
  return [...groups.values()].map(row => ({ key: row.key, productId: row.productId, variantId: [...row.variantIds].join(', ') || null, nameAr: row.nameAr, nameEn: row.nameEn, optionLabel: [...row.optionLabels].join('، '), currency: row.currency, orders: row.orders, units: row.units, lineValueMinor: row.lineValueMinor })).sort((a, b) => b.units - a.units || a.key.localeCompare(b.key))
}
export function inventoryAlerts(products: ManagedProduct[], inventory: InventorySnapshot): InventoryAlert[] {
  return products.flatMap(product => product.variants.map(variant => {
    const stock = stockFor(inventory, product.slug, variant.id)
    return { productId: product.slug, variantId: variant.id, productAr: product.name, productEn: product.nameEn, optionLabel: variant.label, quantity: stock.quantity, threshold: stock.threshold, state: stockState(stock.quantity, stock.threshold), archived: product.status === 'archived', disabled: !variant.enabled }
  }))
}
function timeSeries(orders: DemoOrder[], period: PeriodRange, now: Date): { points: SeriesPoint[]; granularity: 'day' | 'week' | 'month' } {
  if (!orders.length) return { points: [], granularity: 'day' }
  const created = orders.map(x => Date.parse(x.createdAt)).filter(Number.isFinite)
  const start = period.start ?? Math.min(...created.map(x => dateStart(new Date(x))))
  const end = period.end ?? Math.max(dateStart(now) + day, Math.max(...created) + 1)
  const days = Math.ceil((end - start) / day)
  const granularity = days <= 31 ? 'day' : days <= 180 ? 'week' : 'month'
  const points: SeriesPoint[] = []
  for (let from = start; from < end;) {
    const next = granularity === 'day' ? from + day : granularity === 'week' ? from + 7 * day : Date.UTC(new Date(from).getUTCFullYear(), new Date(from).getUTCMonth() + 1, 1)
    const until = Math.min(next, end)
    const subset = orders.filter(x => inRange(x.createdAt, from, until))
    const values: Record<string, number> = {}
    for (const order of subset.filter(x => isEligible(x.status))) { const result = productValue(order); if (result.value !== null) values[order.currency] = (values[order.currency] ?? 0) + result.value }
    points.push({ label: new Date(from).toISOString().slice(0, 10), orders: subset.length, values })
    from = until
  }
  return { points, granularity }
}
export function calculateReport(allOrders: DemoOrder[], products: ManagedProduct[], inventory: InventorySnapshot, input: PeriodInput, now = new Date()): ReportData {
  const period = resolvePeriod(input, now)
  const orders = period.error ? [] : allOrders.filter(x => inRange(x.createdAt, period.start, period.end))
  const previousOrders = period.previousStart === null ? null : allOrders.filter(x => inRange(x.createdAt, period.previousStart, period.previousEnd))
  const alerts = inventoryAlerts(products, inventory)
  const inventoryCounts: Record<StockState, number> = { undefined: 0, out: 0, low: 0, available: 0 }
  alerts.forEach(x => inventoryCounts[x.state]++)
  const series = period.error ? { points: [], granularity: 'day' as const } : timeSeries(orders, period, now)
  return { period, summary: summarize(orders), previous: previousOrders ? summarize(previousOrders) : null, products: performance(orders), inventory: alerts, inventoryCounts, recentOrders: [...orders].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 5), orders, series: series.points, granularity: series.granularity, asOf: now.toISOString() }
}
export function sortPerformance(rows: ProductPerformance[], by: 'units' | 'orders' | 'value') { return [...rows].sort((a, b) => (by === 'orders' ? b.orders - a.orders : by === 'value' ? b.lineValueMinor - a.lineValueMinor : b.units - a.units) || a.key.localeCompare(b.key)) }
