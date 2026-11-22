import { describe, expect, it } from 'vitest'
import { buildDemoOrders, type DemoOrder } from './orderStore'
import { calculateReport, inRange, inventoryAlerts, productValue, resolvePeriod, sortPerformance } from './reportCalculations'
import type { ManagedProduct } from '../thetia/catalogStore'
import type { InventorySnapshot } from '../thetia/inventoryStore'
import { buildReportSheets, buildReportXlsx } from './reportXlsx'
import { strFromU8, unzipSync } from 'fflate'

const now = new Date('2026-11-22T12:00:00.000Z')
const product = (slug = 'ward'): ManagedProduct => ({ slug, name: 'ورد', nameEn: 'WARD', status: 'published', variants: [{ id: `${slug}-option-1`, label: '50 mL', sku: '', price: 100.25, type: 'size', compareAt: null, enabled: true, default: true, demo: false }] }) as ManagedProduct
const emptyInventory: InventorySnapshot = { records: [], movements: [], unreadable: false }
const orders = () => buildDemoOrders([product()], now)

describe('report calculations', () => {
  it('uses UTC inclusive calendar boundaries and equal previous periods', () => {
    const seven = resolvePeriod({ kind: 'last7' }, now)
    expect(new Date(seven.start!).toISOString()).toBe('2026-11-16T00:00:00.000Z')
    expect(new Date(seven.end!).toISOString()).toBe('2026-11-23T00:00:00.000Z')
    expect(seven.previousEnd).toBe(seven.start)
    expect(seven.start! - seven.previousStart!).toBe(seven.end! - seven.start!)
    expect(inRange('2026-11-22T23:59:59.999Z', seven.start, seven.end)).toBe(true)
    expect(inRange('2026-11-23T00:00:00.000Z', seven.start, seven.end)).toBe(false)
    expect(resolvePeriod({ kind: 'custom', from: '2026-11-20', to: '2026-11-19' }, now).error).toBe('invalid-period')
    expect(resolvePeriod({ kind: 'custom', from: '2026-11-20', to: '2026-11-20' }, now).end).toBe(Date.parse('2026-11-21T00:00:00Z'))
    expect(resolvePeriod({ kind: 'all' }, now).previousStart).toBeNull()
  })
  it('counts all orders but values only eligible orders using historical prices, one discount, no shipping', () => {
    const examples = orders(); const p = product()
    const report = calculateReport(examples, [p], emptyInventory, { kind: 'last30' }, now)
    expect(report.summary).toMatchObject({ totalOrders: 5, eligibleOrders: 3, pendingOrders: 1, cancelledOrders: 1 })
    expect(report.summary.currencies[0]).toMatchObject({ currency: 'ILS', productMinor: 39850, includedOrders: 3, excludedOrders: 0 })
    expect(report.summary.currencies[0].averageMinor).toBeCloseTo(39850 / 3)
    p.name = 'اسم جديد'; p.variants[0].price = 999
    expect(calculateReport(examples, [p], emptyInventory, { kind: 'all' }, now).summary.currencies[0].productMinor).toBe(39850)
    expect(report.products[0].nameAr).toBe('ورد')
    expect(report.products[0].lineValueMinor).toBe(40100)
  })
  it('handles empty and missing financial data without zero substitution or division by zero', () => {
    const empty = calculateReport([], [product()], emptyInventory, { kind: 'today' }, now)
    expect(empty.summary.totalOrders).toBe(0)
    expect(empty.summary.currencies).toEqual([])
    expect(empty.series).toEqual([])
    const pendingOnly = calculateReport([orders()[0]], [product()], emptyInventory, { kind: 'all' }, now)
    expect(pendingOnly.summary.currencies[0]).toMatchObject({ productMinor: 0, averageMinor: null })
    const broken = { ...orders()[1], subtotalMinor: null } as unknown as DemoOrder
    expect(productValue(broken).reason).toBe('missing-or-invalid-amounts')
    const report = calculateReport([broken, orders()[2]], [product()], emptyInventory, { kind: 'all' }, now)
    expect(report.summary.currencies[0]).toMatchObject({ includedOrders: 1, excludedOrders: 1, averageMinor: 10025 })
    expect(report.summary.excludedReasons['missing-or-invalid-amounts']).toBe(1)
  })
  it('keeps currencies separate and historical items separate by IDs', () => {
    const examples = orders()
    const usd = { ...examples[1], id: 'usd-order', displayNumber: 'DEMO-0999', currency: 'USD' } as unknown as DemoOrder
    const report = calculateReport([examples[1], usd], [product()], emptyInventory, { kind: 'all' }, now)
    expect(report.summary.currencies.map(x => x.currency)).toEqual(['ILS', 'USD'])
    const other = { ...examples[2], id: 'other', lines: examples[2].lines.map(line => ({ ...line, productId: 'another-ward', variantId: 'another-option', nameAr: 'ورد' })) }
    const missingA = { ...examples[2], id: 'missing-a', lines: examples[2].lines.map(line => ({ ...line, productId: null, variantId: null, nameAr: 'ورد' })) }
    const missingB = { ...examples[2], id: 'missing-b', lines: examples[2].lines.map(line => ({ ...line, productId: null, variantId: null, nameAr: 'ورد' })) }
    const products = calculateReport([examples[2], other, missingA, missingB], [product()], emptyInventory, { kind: 'all' }, now).products
    expect(products).toHaveLength(4)
    expect(sortPerformance(products, 'orders')).toHaveLength(4)
  })
  it('distinguishes undefined, zero and low stock from current records', () => {
    const p = product(); p.variants.push({ ...p.variants[0], id: 'ward-option-2', label: '100 mL' }, { ...p.variants[0], id: 'ward-option-3', label: '15 mL' })
    const inventory: InventorySnapshot = { ...emptyInventory, records: [{ productId: 'ward', variantId: 'ward-option-1', quantity: 0, threshold: null, lastMovementAt: null }, { productId: 'ward', variantId: 'ward-option-2', quantity: 2, threshold: 2, lastMovementAt: null }] }
    expect(inventoryAlerts([p], inventory).map(x => x.state)).toEqual(['out', 'low', 'undefined'])
    const one = calculateReport([], [p], inventory, { kind: 'today' }, now)
    const all = calculateReport([], [p], inventory, { kind: 'all' }, now)
    expect(one.inventoryCounts).toEqual(all.inventoryCounts)
  })
  it('fills zero days and uses weekly buckets for longer periods', () => {
    const seven = calculateReport(orders(), [product()], emptyInventory, { kind: 'last7' }, now)
    expect(seven.series).toHaveLength(7)
    expect(seven.series[0].orders).toBe(0)
    expect(calculateReport(orders(), [product()], emptyInventory, { kind: 'custom', from: '2026-10-01', to: '2026-11-22' }, now).granularity).toBe('week')
  })
  it('exports a real four-sheet xlsx and reads its XML back with numeric amount cells and no PII', () => {
    const report = calculateReport(orders(), [product()], emptyInventory, { kind: 'last30' }, now)
    const sheets = buildReportSheets(report, false)
    expect(sheets.map(x => x.name)).toEqual(['Summary', 'Orders', 'Products', 'Inventory'])
    expect(sheets[0].rows.some(row => row.includes('UTC'))).toBe(true)
    const bytes = buildReportXlsx(report, false)
    expect([...bytes.slice(0, 2)]).toEqual([80, 75])
    const files = unzipSync(bytes)
    expect(Object.keys(files).filter(x => x.startsWith('xl/worksheets/'))).toHaveLength(4)
    const workbook = strFromU8(files['xl/workbook.xml'])
    expect(workbook).toContain('name="Summary"')
    expect(workbook).toContain('name="Inventory"')
    const orderSheet = strFromU8(files['xl/worksheets/sheet2.xml'])
    expect(orderSheet).toContain('DEMO-0001')
    expect(orderSheet).toMatch(/<c r="G3" s="1"><v>200\.5<\/v><\/c>/)
    expect(orderSheet).not.toContain('example.com')
    expect(orderSheet).not.toContain('00000000')
    const malicious = { ...orders()[1], lines: orders()[1].lines.map(line => ({ ...line, nameAr: '=HYPERLINK("bad")', nameEn: '=SUM(1)' })) }
    const safe = buildReportXlsx(calculateReport([malicious], [product()], emptyInventory, { kind: 'all' }, now), false)
    const productSheet = strFromU8(unzipSync(safe)['xl/worksheets/sheet3.xml'])
    expect(productSheet).toContain('t="inlineStr"')
    expect(productSheet).toContain('=HYPERLINK')
    expect(productSheet).not.toContain('<f>')
  })
})
