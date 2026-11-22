import type { Item, Kind, Size } from './catalog'

export type OptionType = 'size' | 'fit' | 'pack'
export interface Variant {
  id: string; sku: string; type: OptionType; label: string; price: number; compareAt: number | null; enabled: boolean; default: boolean; demo: boolean
}
export interface ProductPhoto { id: string; source: 'remote' | 'local'; url?: string; altAr: string; altEn: string; primary: boolean }

export const optionType = (kind: Kind): OptionType => kind === 'hoodie' ? 'fit' : kind === 'package' ? 'pack' : 'size'
export const migrateSizes = (item: Item): Variant[] => item.sizes.map((size, index) => ({
  id: `${item.slug}-option-${index + 1}`, sku: '', type: optionType(item.kind), label: size.label, price: size.price,
  compareAt: item.was && item.sizes.length === 1 && item.was > size.price ? item.was : null,
  enabled: true, default: index === 0, demo: true,
}))
export const migratePhoto = (item: Item): ProductPhoto[] => item.image ? [{ id: `${item.slug}-photo-1`, source: 'remote', url: item.image, altAr: item.name, altEn: item.latin, primary: true }] : []
export const enabledVariants = (variants: Variant[]) => variants.filter(v => v.enabled)
export const toSizes = (variants: Variant[]): Size[] => enabledVariants(variants).map(v => ({ label: v.label, price: v.price }))
export const normalizedSku = (sku: string) => sku.trim().toLocaleLowerCase()
export function validateVariants(variants: Variant[]): string | null {
  if (new Set(variants.map(v => v.id)).size !== variants.length) return 'variant-id'
  if (variants.some(v => !v.label.trim() || (!v.demo && !v.sku.trim()))) return 'variant-required'
  if (variants.some(v => !Number.isFinite(v.price) || v.price <= 0 || Math.abs(Math.round(v.price * 100) - v.price * 100) > 1e-7)) return 'variant-price'
  if (variants.some(v => v.compareAt !== null && (!Number.isFinite(v.compareAt) || v.compareAt <= v.price || Math.abs(Math.round(v.compareAt * 100) - v.compareAt * 100) > 1e-7))) return 'variant-compare'
  const skus = variants.map(v => normalizedSku(v.sku)).filter(Boolean)
  if (new Set(skus).size !== skus.length) return 'variant-sku'
  const labels = variants.map(v => v.label.trim().toLocaleLowerCase())
  if (new Set(labels).size !== labels.length) return 'variant-label'
  if (variants.filter(v => v.default).length !== (variants.some(v => v.enabled) ? 1 : 0) || variants.some(v => v.default && !v.enabled)) return 'variant-default'
  return null
}
export const variantPriceText = (variants: Variant[], money: (n: number) => string) => {
  const prices = enabledVariants(variants).map(v => v.price).sort((a, b) => a - b)
  if (!prices.length) return '—'
  return prices.length > 1 && prices[0] !== prices[prices.length - 1] ? `${money(prices[0])} – ${money(prices[prices.length - 1])}` : money(prices[0])
}
