import { describe, expect, it } from 'vitest'
import { buildDemoOrders, createOrderService, nextStatuses, orderTotal, parseOrders, validOrder } from './orderStore'
import type { ManagedProduct } from '../thetia/catalogStore'

const product = (): ManagedProduct => ({ slug: 'ward', name: 'ورد', nameEn: 'WARD', status: 'published', variants: [{ id: 'ward-option-1', label: '50 mL', sku: 'WARD-50', price: 100.25, type: 'size', compareAt: null, enabled: true, default: true, demo: false }] }) as ManagedProduct
const memory = () => { const data = new Map<string, string>(); let fail = false; return { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => { if (fail) throw Error('storage failed'); data.set(key, value) }, fail: (value: boolean) => { fail = value }, data } }

describe('local demo orders', () => {
  it('starts empty, loads only on demand, and never duplicates samples', () => {
    const storage = memory(); const service = createOrderService(storage)
    expect(service.getSnapshot().orders).toEqual([])
    expect(storage.data.size).toBe(0)
    expect(service.loadSamples([product()])).toBeNull()
    expect(service.getSnapshot().orders).toHaveLength(5)
    expect(service.loadSamples([product()])).toBe('duplicate')
    expect(createOrderService(storage).getSnapshot().orders).toHaveLength(5)
  })
  it('uses catalog price at creation and keeps an immutable historical snapshot', () => {
    const p = product(); const orders = buildDemoOrders([p], new Date('2026-11-22T10:00:00.000Z'))
    expect(orders[0].lines[0].unitMinor).toBe(10025)
    expect(orders[1].lines[0].totalMinor).toBe(20050)
    expect(orders[1].totalMinor).toBe(21300)
    p.name = 'اسم جديد'; p.variants[0].price = 300
    expect(orders[0].lines[0].nameAr).toBe('ورد')
    expect(orders[0].lines[0].unitMinor).toBe(10025)
    expect(orders.every(validOrder)).toBe(true)
    expect(orders[4].shippingMinor).toBeNull()
    expect(orders[4].totalMinor).toBeNull()
  })
  it('validates minor-unit arithmetic and discounts', () => {
    const line = buildDemoOrders([product()])[0].lines[0]
    expect(orderTotal([line], 25, 150)).toEqual({ subtotalMinor: 10025, totalMinor: 10150 })
    expect(orderTotal([line], 10026, 0)).toBeNull()
    expect(orderTotal([line], 0.5, 0)).toBeNull()
    expect(orderTotal([line], 0, null)).toEqual({ subtotalMinor: 10025, totalMinor: null })
    const bad = { ...buildDemoOrders([product()])[0], lines: [{ ...line, quantity: 1.5 }] }
    expect(validOrder(bad)).toBe(false)
  })
  it('allows only the specified workflow, requires cancellation reason, and persists notes and history', () => {
    const storage = memory(); const service = createOrderService(storage); service.loadSamples([product()])
    const id = 'demo-order-0001'
    expect(service.transition(id, 'x1', 'pending', 'shipped', '')).toBe('transition')
    expect(service.transition(id, 'x2', 'pending', 'cancelled', ' ')).toBe('reason')
    expect(service.transition(id, 'x3', 'pending', 'confirmed', '')).toBeNull()
    expect(service.transition(id, 'x3', 'pending', 'confirmed', '')).toBe('duplicate')
    expect(service.transition(id, 'x4', 'pending', 'cancelled', 'reason')).toBe('stale')
    expect(service.transition(id, 'x5', 'confirmed', 'shipped', '')).toBeNull()
    expect(service.transition(id, 'x6', 'shipped', 'delivered', '')).toBeNull()
    expect(service.transition(id, 'x7', 'delivered', 'cancelled', 'reason')).toBe('transition')
    expect(service.addNote(id, 'n1', ' ')).toBe('note')
    expect(service.addNote(id, 'n1', 'Call customer')).toBeNull()
    expect(service.addNote(id, 'n1', 'Call customer')).toBe('duplicate')
    const loaded = createOrderService(storage).getSnapshot().orders[0]
    expect(loaded.status).toBe('delivered')
    expect(loaded.events.map(x => x.to)).toEqual(['confirmed', 'shipped', 'delivered'])
    expect(loaded.notes[0].text).toBe('Call customer')
    expect(nextStatuses.cancelled).toEqual([])
  })
  it('keeps status and event together on write failure and never touches bag or inventory', () => {
    const storage = memory(); storage.data.set('thetia-bag', '[{"slug":"ward"}]'); storage.data.set('thetia-admin-inventory-v1', '{"balance":9}')
    const service = createOrderService(storage); service.loadSamples([product()])
    const before = storage.data.get('thetia-admin-orders-v1')
    storage.fail(true)
    expect(service.transition('demo-order-0001', 'x1', 'pending', 'confirmed', '')).toBe('storage')
    expect(service.getSnapshot().orders[0].status).toBe('pending')
    expect(storage.data.get('thetia-admin-orders-v1')).toBe(before)
    expect(storage.data.get('thetia-bag')).toBe('[{"slug":"ward"}]')
    expect(storage.data.get('thetia-admin-inventory-v1')).toBe('{"balance":9}')
    expect(service.addNote('demo-order-0001', 'note-1', 'Internal text')).toBe('storage')
    expect(service.getSnapshot().orders[0].notes).toEqual([])
  })
  it('re-reads status changed by another tab before confirming', () => {
    const storage = memory(); const first = createOrderService(storage); first.loadSamples([product()])
    const second = createOrderService(storage)
    expect(first.transition('demo-order-0001', 'first-action', 'pending', 'confirmed', '')).toBeNull()
    expect(second.transition('demo-order-0001', 'second-action', 'pending', 'cancelled', 'Reason')).toBe('stale')
    expect(second.getSnapshot().orders[0].status).toBe('confirmed')
  })
  it('preserves unreadable data instead of replacing it with samples', () => {
    expect(parseOrders('{broken').unreadable).toBe(true)
    const storage = { getItem: () => '{broken', setItem: () => { throw Error('must not overwrite') } }
    expect(createOrderService(storage).loadSamples([product()])).toBe('migration')
  })
  it('cancels a second order and never allows follow-up transitions', () => {
    const service = createOrderService(memory()); service.loadSamples([product()])
    expect(service.transition('demo-order-0001', 'cancel-1', 'pending', 'cancelled', 'Customer changed mind')).toBeNull()
    expect(service.transition('demo-order-0001', 'next', 'cancelled', 'confirmed', '')).toBe('transition')
    expect(service.getSnapshot().orders[0].status).toBe('cancelled')
  })
})
