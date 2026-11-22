import { describe, expect, it } from 'vitest'
import { items, money } from './catalog'
import { migrateSizes, validateVariants, variantPriceText } from './variants'

describe('purchase options', () => {
  const legacy = items.find(x => x.sizes.length > 1) ?? items[0]
  it('migrates legacy sizes with stable IDs and unchanged prices', () => {
    const a = migrateSizes(legacy)
    const b = migrateSizes(legacy)
    expect(a).toEqual(b)
    expect(a.map(x => [x.label, x.price])).toEqual(legacy.sizes.map(x => [x.label, x.price]))
    expect(a.every(x => x.demo)).toBe(true)
    expect(a.filter(x => x.default)).toHaveLength(1)
  })
  it('validates decimals, compare-at prices, labels, SKU, and default', () => {
    const first = { ...migrateSizes(legacy)[0], sku: ' AB-1 ', demo: false }
    expect(validateVariants([first])).toBeNull()
    expect(validateVariants([{ ...first, price: 1.234 }])).toBe('variant-price')
    expect(validateVariants([{ ...first, compareAt: first.price }])).toBe('variant-compare')
    expect(validateVariants([first, { ...first, id: 'other', sku: 'ab-1', label: 'Other', default: false }])).toBe('variant-sku')
    expect(validateVariants([first, { ...first, id: 'other', sku: 'B', default: false }])).toBe('variant-label')
    expect(validateVariants([{ ...first, default: false }])).toBe('variant-default')
  })
  it('calculates price range from enabled options and preserves decimals', () => {
    const options = [{ ...migrateSizes(legacy)[0], price: 100.25, default: true }, { ...migrateSizes(legacy)[0], id: 'second', sku: 'B', label: 'B', price: 200.5, default: false, enabled: false }]
    expect(variantPriceText(options, money)).toBe(money(100.25))
    expect(money(100.25)).toContain('100.25')
  })
})
