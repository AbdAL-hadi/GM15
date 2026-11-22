import { describe, expect, it } from 'vitest'
import { items } from './catalog'
import { migrateSizes } from './variants'
import { reconcileBag } from './bagRules'

describe('bag option reconciliation', () => {
  const seed = items.find(x => x.sizes.length > 1) ?? items[0]
  const variants = migrateSizes(seed)
  const item = { ...seed, variants }
  it('migrates legacy lines and updates current price while keeping size distinct', () => {
    const line = { slug: seed.slug, size: variants[0].label, price: variants[0].price + 10, qty: 2 }
    const [next] = reconcileBag([line], [item])
    expect(next.variantId).toBe(variants[0].id)
    expect(next.price).toBe(variants[0].price)
    expect(next.priceChanged).toBe(true)
    if (variants[1]) expect(reconcileBag([{ ...line, size: variants[1].label }], [item])[0].variantId).toBe(variants[1].id)
  })
  it('marks disabled and removed options unavailable without repricing custom refills', () => {
    const line = { slug: seed.slug, variantId: variants[0].id, size: variants[0].label, price: variants[0].price, qty: 1 }
    expect(reconcileBag([line], [{ ...item, variants: variants.map(v => ({ ...v, enabled: false })) }])[0].unavailable).toBe(true)
    expect(reconcileBag([line], [])[0].unavailable).toBe(true)
    expect(reconcileBag([{ ...line, detail: 'Refill', price: 47 }], [])[0].price).toBe(47)
  })
})
