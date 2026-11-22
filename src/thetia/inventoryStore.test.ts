import { describe, expect, it } from 'vitest'
import { calculateMovement, createInventoryService, parseInventory, stockFor, stockState } from './inventoryStore'
import { canAddStandardLine, lineStockIssue } from './bagRules'
import type { Line } from './bag'

const memory = () => { let raw: string | null = null; let fail = false; return { getItem: () => raw, setItem: (_: string, value: string) => { if (fail) throw Error('quota'); raw = value }, fail: (v: boolean) => { fail = v }, raw: () => raw } }
const input = (id: string, type: 'opening' | 'add' | 'damage' | 'adjust', amount: number, expectedQuantity: number | null) => ({ id, productId: 'ward', variantId: 'ward-option-1', productName: 'ورد', variantLabel: '50ml', sku: '', type, amount, reason: 'جرد تجريبي', expectedQuantity })

describe('inventory state and movement rules', () => {
  it('keeps undefined distinct from zero and applies optional thresholds', () => {
    expect(stockState(null, null)).toBe('undefined')
    expect(stockState(0, null)).toBe('out')
    expect(stockState(1, null)).toBe('available')
    expect(stockState(1, 0)).toBe('available')
    expect(stockState(1, 1)).toBe('low')
  })
  it('validates opening, add, damage, and adjustment', () => {
    expect(calculateMovement(null, 'opening', 0, 'reason')).toEqual({ change: 0, next: 0 })
    expect(calculateMovement(2, 'add', 3, 'reason')).toEqual({ change: 3, next: 5 })
    expect(calculateMovement(5, 'damage', 2, 'reason')).toEqual({ change: -2, next: 3 })
    expect(calculateMovement(5, 'adjust', 1, 'reason')).toEqual({ change: -4, next: 1 })
    expect(calculateMovement(null, 'add', 1, 'reason')).toBe('opening-required')
    expect(calculateMovement(1, 'damage', 2, 'reason')).toBe('insufficient')
    expect(calculateMovement(2, 'adjust', 2, 'reason')).toBe('unchanged')
    for (const invalid of [-1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) expect(calculateMovement(null, 'opening', invalid, 'reason')).toBe('invalid')
    expect(calculateMovement(null, 'opening', 1, ' ')).toBe('invalid')
  })
  it('writes balance and movement together, reloads, and preserves history independent of catalog status', () => {
    const storage = memory(); const service = createInventoryService(storage)
    expect(stockFor(service.getSnapshot(), 'ward', 'ward-option-1').quantity).toBeNull()
    expect(service.recordMovement(input('a', 'opening', 2, null))).toBeNull()
    expect(service.recordMovement(input('b', 'add', 3, 2))).toBeNull()
    expect(service.recordMovement(input('c', 'damage', 1, 5))).toBeNull()
    expect(service.recordMovement(input('d', 'adjust', 1, 4))).toBeNull()
    expect(service.setThreshold('ward', 'ward-option-1', 1)).toBeNull()
    const loaded = createInventoryService(storage).getSnapshot()
    expect(stockFor(loaded, 'ward', 'ward-option-1')).toMatchObject({ quantity: 1, threshold: 1 })
    expect(loaded.movements.map(x => x.change)).toEqual([2, 3, -1, -3])
    expect(loaded.movements.every(x => x.localDemo && x.productName === 'ورد' && x.variantLabel === '50ml')).toBe(true)
  })
  it('rejects duplicates, stale balances, and storage failures without partial mutations', () => {
    const storage = memory(); const service = createInventoryService(storage)
    expect(service.recordMovement(input('a', 'opening', 2, null))).toBeNull()
    expect(service.recordMovement(input('a', 'opening', 2, null))).toBe('duplicate')
    expect(service.recordMovement(input('b', 'add', 1, null))).toBe('stale')
    const prior = storage.raw(); storage.fail(true)
    expect(service.recordMovement(input('c', 'add', 1, 2))).toBe('storage')
    expect(storage.raw()).toBe(prior)
    expect(stockFor(service.getSnapshot(), 'ward', 'ward-option-1').quantity).toBe(2)
    expect(service.getSnapshot().movements).toHaveLength(1)
  })
  it('preserves unreadable stored data', () => {
    expect(parseInventory('{bad').unreadable).toBe(true)
    const storage = { getItem: () => '{bad', setItem: () => { throw Error('must not overwrite') } }
    expect(createInventoryService(storage).recordMovement(input('a', 'opening', 1, null))).toBe('migration')
  })
  it('checks total quantity in the bag without changing inventory', () => {
    const storage = memory(); const service = createInventoryService(storage)
    expect(service.recordMovement(input('a', 'opening', 2, null))).toBeNull()
    const line: Line = { slug: 'ward', productId: 'ward', variantId: 'ward-option-1', size: '50ml', price: 100, qty: 2 }
    expect(canAddStandardLine([line], service.getSnapshot(), 'ward', 'ward-option-1', 1)).toBe(false)
    expect(lineStockIssue(line, [line], service.getSnapshot())).toBeNull()
    expect(service.recordMovement(input('b', 'damage', 1, 2))).toBeNull()
    expect(lineStockIssue(line, [line], service.getSnapshot())).toBe('exceeded')
    expect(stockFor(service.getSnapshot(), 'ward', 'ward-option-1').quantity).toBe(1)
  })
})
