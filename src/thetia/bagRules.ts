import type { Item } from './catalog'
import type { Line } from './bag'
import type { InventorySnapshot } from './inventoryStore'
import { stockFor } from './inventoryStore'

export function standardLineQuantity(lines: Line[], productId: string, variantId: string): number {
  return lines.filter(x => !x.title && !x.detail && (x.productId ?? x.slug) === productId && x.variantId === variantId).reduce((sum, x) => sum + x.qty, 0)
}
export function canAddStandardLine(lines: Line[], inventory: InventorySnapshot, productId: string, variantId: string, quantity: number): boolean {
  const stock = stockFor(inventory, productId, variantId).quantity
  return Number.isSafeInteger(quantity) && quantity > 0 && (stock === null || standardLineQuantity(lines, productId, variantId) + quantity <= stock)
}
export function lineStockIssue(line: Line, lines: Line[], inventory: InventorySnapshot): 'out' | 'exceeded' | null {
  if (line.title || line.detail || !line.variantId) return null
  const stock = stockFor(inventory, line.productId ?? line.slug, line.variantId).quantity
  if (stock === null) return null
  if (stock === 0) return 'out'
  return standardLineQuantity(lines, line.productId ?? line.slug, line.variantId) > stock ? 'exceeded' : null
}

export function reconcileBag(lines: Line[], items: Item[]): Line[] {
  return lines.map(line => {
    // Refill and custom blends retain their existing pricing rules.
    if (line.title || line.detail) return line
    const item = items.find(x => x.slug === (line.productId || line.slug))
    const variant = item?.variants?.find(v => v.id === line.variantId) ?? (!line.variantId ? item?.variants?.find(v => v.label === line.size) : undefined)
    if (!item || !variant || !variant.enabled) return { ...line, unavailable: true }
    return { ...line, productId: item.slug, variantId: variant.id, size: variant.label, price: variant.price, unavailable: false, priceChanged: line.priceChanged || line.price !== variant.price }
  })
}
