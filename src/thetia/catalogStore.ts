import { useEffect, useMemo, useSyncExternalStore } from 'react'
import { english, items as seedItems, newArrivals, story, type Item, type Kind } from './catalog'
import { migratePhoto, migrateSizes, toSizes, validateVariants, type ProductPhoto, type Variant } from './variants'
import { deleteImages, getImage, putImages } from './imageStore'
import { migrateScentNotes, scentNotesToLegacy, validateScentNotes, type ScentNote } from './scentContent'
import { catalogSource } from './catalogApi'
import { adminCatalogStore, publicCatalogStore, useApiAdminCatalog, useApiPublicCatalog } from './apiCatalogStore'

export type ProductStatus = 'published' | 'draft' | 'archived'
export interface ManagedProduct {
  id?: string
  revision?: number
  slug: string
  name: string
  nameEn: string
  kind: Kind
  description: string
  descriptionEn: string
  taglineAr: string
  taglineEn: string
  storyAr: string
  storyEn: string
  scentNotes: ScentNote[]
  status: ProductStatus
  updatedAt: string | null
  data: Item | null
  variants: Variant[]
  gallery: ProductPhoto[]
}

const key = 'thetia-admin-products-v1'
const kinds: Kind[] = ['perfume', 'oil', 'cream', 'package', 'hoodie']
const statuses: ProductStatus[] = ['published', 'draft', 'archived']
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const seed = (): ManagedProduct[] => seedItems.map(item => ({ slug: item.slug, name: item.name, nameEn: english[item.slug]?.name ?? item.latin, kind: item.kind, description: item.description, descriptionEn: english[item.slug]?.description ?? '', taglineAr: item.taglineAr ?? '', taglineEn: item.tagline ?? '', storyAr: story[item.slug]?.ar ?? '', storyEn: story[item.slug]?.en ?? '', scentNotes: migrateScentNotes(item), status: 'published', updatedAt: null, data: item, variants: migrateSizes(item), gallery: migratePhoto(item) }))
const upgrade = (rows: ManagedProduct[]): ManagedProduct[] => rows.map(row => ({ ...row, variants: Array.isArray(row.variants) ? row.variants : row.data ? migrateSizes(row.data) : [], gallery: Array.isArray(row.gallery) ? row.gallery : row.data ? migratePhoto(row.data) : [], taglineAr: typeof row.taglineAr === 'string' ? row.taglineAr : row.data?.taglineAr ?? '', taglineEn: typeof row.taglineEn === 'string' ? row.taglineEn : row.data?.tagline ?? '', storyAr: typeof row.storyAr === 'string' ? row.storyAr : story[row.slug]?.ar ?? '', storyEn: typeof row.storyEn === 'string' ? row.storyEn : story[row.slug]?.en ?? '', scentNotes: Array.isArray(row.scentNotes) ? row.scentNotes : row.data ? migrateScentNotes(row.data) : [] }))

/* A browser that saved the catalogue before a new product launched still gets the new product. */
const withNewArrivals = (rows: ManagedProduct[]): ManagedProduct[] => {
  const missing = seed().filter(row => newArrivals.includes(row.slug) && !rows.some(x => x.slug === row.slug))
  return missing.length ? [...missing, ...rows] : rows
}

function valid(value: unknown): value is ManagedProduct[] {
  if (!Array.isArray(value) || !value.every(x => x && typeof x === 'object')) return false
  const rows = value as ManagedProduct[]
  const validData = (x: ManagedProduct) => x.data === null || (typeof x.data === 'object' && x.data.slug === x.slug && x.data.kind === x.kind && typeof x.data.image === 'string' && typeof x.data.latin === 'string' && typeof x.data.shape === 'string' && typeof x.data.liquid === 'string' && x.data.strength !== null && [1, 2, 3].includes(x.data.strength) && Array.isArray(x.data.sizes) && x.data.sizes.every(s => s && typeof s.label === 'string' && Number.isFinite(s.price)) && Array.isArray(x.data.notes) && x.data.notes.every(n => typeof n === 'string') && Array.isArray(x.data.families) && x.data.families.every(f => typeof f === 'string') && Array.isArray(x.data.for) && x.data.for.every(f => typeof f === 'string') && Array.isArray(x.data.time))
  return rows.every(x => slugPattern.test(x.slug) && typeof x.name === 'string' && typeof x.nameEn === 'string' && kinds.includes(x.kind) && typeof x.description === 'string' && typeof x.descriptionEn === 'string' && typeof x.taglineAr === 'string' && typeof x.taglineEn === 'string' && typeof x.storyAr === 'string' && typeof x.storyEn === 'string' && Array.isArray(x.scentNotes) && x.scentNotes.every(n => n && typeof n.id === 'string' && typeof n.ar === 'string' && typeof n.en === 'string' && ['top', 'heart', 'base', 'general'].includes(n.stage)) && statuses.includes(x.status) && (x.updatedAt === null || typeof x.updatedAt === 'string') && validData(x) && Array.isArray(x.variants) && x.variants.every(v => v && typeof v.id === 'string' && typeof v.label === 'string' && typeof v.sku === 'string' && ['size', 'fit', 'pack'].includes(v.type) && typeof v.price === 'number' && (v.compareAt === null || typeof v.compareAt === 'number') && typeof v.enabled === 'boolean' && typeof v.default === 'boolean' && typeof v.demo === 'boolean') && Array.isArray(x.gallery) && x.gallery.length <= 8 && x.gallery.every(p => p && typeof p.id === 'string' && (p.source === 'remote' || p.source === 'local') && (p.source === 'local' || typeof p.url === 'string') && typeof p.altAr === 'string' && typeof p.altEn === 'string' && typeof p.primary === 'boolean')) && new Set(rows.map(x => x.slug)).size === rows.length
}

const parseStored = (raw: string | null): ManagedProduct[] | null => {
  if (!raw) return null
  try { const parsed: unknown = JSON.parse(raw); if (parsed && typeof parsed === 'object' && 'version' in parsed && (parsed.version === 1 || parsed.version === 2 || parsed.version === 3) && 'products' in parsed) { const rows = upgrade(parsed.products as ManagedProduct[]); if (valid(rows)) return rows } } catch { /* keep the raw snapshot untouched */ }
  return null
}
export function restore(raw: string | null): ManagedProduct[] { return parseStored(raw) ?? seed() }

const persistedRaw = (() => { try { return localStorage.getItem(key) } catch { return null } })()
const storedSnapshot = parseStored(persistedRaw)
const parsedSnapshot = storedSnapshot && withNewArrivals(storedSnapshot)
let unreadableStorage = persistedRaw !== null && parsedSnapshot === null
let snapshot: ManagedProduct[] = parsedSnapshot ?? seed()
const listeners = new Set<() => void>()
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }
const imageUrls = new Map<string, string>()
let hydration: Promise<void> | null = null
const hydrateImages = () => {
  if (hydration || typeof indexedDB === 'undefined') return
  hydration = (async () => { for (const id of new Set(snapshot.flatMap(row => row.gallery.filter(p => p.source === 'local').map(p => p.id)))) { try { const blob = await getImage(id); if (blob && !imageUrls.has(id)) imageUrls.set(id, URL.createObjectURL(blob)) } catch { /* keep gallery metadata; do not erase data */ } } snapshot = [...snapshot]; listeners.forEach(listener => listener()) })()
}
export const photoUrl = (photo: ProductPhoto) => photo.source === 'remote' ? photo.url ?? '' : imageUrls.get(photo.id) ?? ''
export const getLocalProducts = () => snapshot
export const getProducts = () => catalogSource === 'api' ? adminCatalogStore.getSnapshot().rows : snapshot
export const refreshProducts = () => { try { const raw = localStorage.getItem(key); const next = raw === null ? seed() : parseStored(raw); if (!next) return false; snapshot = next; listeners.forEach(listener => listener()); return true } catch { return false } }
if (typeof window !== 'undefined') window.addEventListener('storage', event => { if (event.key === key) refreshProducts() })
export const useProducts = () => {
  useEffect(() => { if (catalogSource === 'local') hydrateImages() }, [])
  const localRows = useSyncExternalStore(subscribe, getLocalProducts, getLocalProducts)
  const api = useApiAdminCatalog()
  return catalogSource === 'api' ? api.rows : localRows
}
export const useAdminCatalogState = () => useApiAdminCatalog()
export const published = (rows: ManagedProduct[]) => rows.filter(x => x.status === 'published' && x.data && x.gallery.some(p => p.primary) && x.variants.some(v => v.enabled) && !validateVariants(x.variants))
const toItem = (row: ManagedProduct): Item => ({ ...row.data!, name: row.name, nameEn: row.nameEn, description: row.description, descriptionEn: row.descriptionEn, tagline: row.taglineEn, taglineAr: row.taglineAr, storyAr: row.storyAr, storyEn: row.storyEn, scentNotes: row.scentNotes, ...scentNotesToLegacy(row.scentNotes), kind: row.kind, image: photoUrl(row.gallery.find(p => p.primary)!) || row.data!.image, sizes: toSizes(row.variants), variants: row.variants, gallery: row.gallery.map(p => ({ ...p, url: photoUrl(p) })).filter(p => p.url) })
/* Front-end-only products: new arrivals (catalog.ts `newArrivals`, e.g. Misk) live in the site's code, not in the
   database, so the live site adds them to whatever the API returns. If the database later gets a product with the
   same slug, the database version wins. Cached per API snapshot so React sees a stable list. */
const frontEndRows = seed().filter(row => newArrivals.includes(row.slug))
let frontEndCache: { from: ManagedProduct[]; to: ManagedProduct[] } | null = null
const withFrontEndProducts = (rows: ManagedProduct[]): ManagedProduct[] => {
  if (frontEndCache?.from === rows) return frontEndCache.to
  const extra = frontEndRows.filter(row => !rows.some(x => x.slug === row.slug))
  const to = extra.length ? [...extra, ...rows] : rows
  frontEndCache = { from: rows, to }
  return to
}

export const useCatalog = () => {
  const localRows = useSyncExternalStore(subscribe, getLocalProducts, getLocalProducts)
  const api = useApiPublicCatalog()
  const rows = catalogSource === 'api' ? withFrontEndProducts(api.rows) : localRows
  return useMemo(() => {
    const items = published(rows).map(toItem)
    return { items, perfumes: items.filter(x => x.kind === 'perfume'), getItem: (slug: string) => items.find(x => x.slug === slug), status: catalogSource === 'api' ? api.status : 'ready' as const, error: catalogSource === 'api' ? api.error : null, stale: catalogSource === 'api' ? api.stale : false, retry: publicCatalogStore.refresh }
  }, [rows, api.status, api.error, api.stale])
}
export const currentItem = (slug: string) => {
  const row = published(catalogSource === 'api' ? withFrontEndProducts(publicCatalogStore.getSnapshot().rows) : snapshot).find(x => x.slug === slug)
  return row ? toItem(row) : undefined
}

export function readLocalCatalog(): { products: ManagedProduct[]; raw: string | null; error: string | null } {
  try {
    const raw = localStorage.getItem(key)
    const products = raw === null ? seed() : parseStored(raw)
    return products ? { products, raw, error: null } : { products: [], raw, error: 'Local catalog cannot be read safely' }
  } catch { return { products: [], raw: null, error: 'Local browser storage is unavailable' } }
}

export function validateProduct(row: ManagedProduct, rows: ManagedProduct[], originalSlug?: string): string | null {
  if (!row.name.trim() || !row.description.trim() || (!originalSlug && (!row.nameEn.trim() || !row.descriptionEn.trim()))) return 'required'
  if (!slugPattern.test(row.slug)) return 'slug'
  if (rows.some(x => x.slug === row.slug && x.slug !== originalSlug)) return 'duplicate'
  if (originalSlug && row.slug !== originalSlug) return 'immutable'
  const variantError = validateVariants(row.variants)
  if (variantError) return variantError
  const noteError = validateScentNotes(row.scentNotes)
  if (noteError) return noteError
  if (row.gallery.length > 8 || (row.gallery.length && row.gallery.filter(p => p.primary).length !== 1) || row.gallery.some(p => !p.altAr.trim() || !p.altEn.trim())) return 'image-invalid'
  if (row.status === 'published' && (!row.gallery.some(p => p.primary) || !row.variants.some(v => v.enabled))) return 'incomplete'
  return null
}

export function saveProduct(row: ManagedProduct, originalSlug?: string): string | null {
  if (unreadableStorage) return 'migration'
  const error = validateProduct(row, snapshot, originalSlug)
  if (error) return error
  const legacyNotes = scentNotesToLegacy(row.scentNotes)
  const data: Item | null = row.data ? { ...row.data, ...legacyNotes, kind: row.kind, sizes: toSizes(row.variants), image: row.gallery.find(p => p.primary)?.source === 'remote' ? row.gallery.find(p => p.primary)?.url ?? '' : '' } : row.status === 'published' ? { slug: row.slug, name: row.name, latin: row.nameEn, kind: row.kind, image: '', description: row.description, ...legacyNotes, for: [], families: [], sizes: toSizes(row.variants), shape: 'tall', liquid: '#ffffff', strength: 1, time: [] } : null
  const savedRow = { ...row, data, updatedAt: new Date().toISOString() }
  const next = originalSlug ? snapshot.map(x => x.slug === originalSlug ? savedRow : x) : [...snapshot, { ...savedRow, status: 'draft' as const }]
  try { localStorage.setItem(key, JSON.stringify({ version: 3, products: next })) } catch { return 'storage' }
  snapshot = next
  unreadableStorage = false
  listeners.forEach(listener => listener())
  return null
}
export async function saveProductWithImages(row: ManagedProduct, files: Map<string, File>, originalSlug?: string): Promise<string | null> {
  const issue = validateProduct(row, snapshot, originalSlug)
  if (issue) return issue
  const newIds = [...files.keys()]
  const previous = snapshot.find(x => x.slug === originalSlug)
  try { await putImages(files) } catch { return 'image-storage' }
  const error = saveProduct(row, originalSlug)
  if (error) { await deleteImages(newIds).catch(() => {}); return error }
  files.forEach((file, id) => imageUrls.set(id, URL.createObjectURL(file)))
  const removed = previous?.gallery.filter(p => p.source === 'local' && !row.gallery.some(q => q.id === p.id)).map(p => p.id) ?? []
  await deleteImages(removed).catch(() => {})
  removed.forEach(id => { const url = imageUrls.get(id); if (url) URL.revokeObjectURL(url); imageUrls.delete(id) })
  snapshot = [...snapshot]; listeners.forEach(listener => listener())
  return null
}
export function setProductStatus(slug: string, status: ProductStatus): string | null {
  const row = snapshot.find(x => x.slug === slug)
  if (!row) return 'missing'
  return saveProduct({ ...row, status }, slug)
}

export const proposeSlug = (name: string) => name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
