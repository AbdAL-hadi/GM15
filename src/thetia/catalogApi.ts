import { adminRequest, apiBase } from '../admin/adminAuth'
import type { Item } from './catalog'
import type { ManagedProduct, ProductStatus } from './catalogStore'
import { scentNotesToLegacy } from './scentContent'
import { toSizes, type ProductPhoto, type Variant } from './variants'

export const catalogSource: 'local' | 'api' = import.meta.env.VITEST ? 'local' : import.meta.env.PROD || import.meta.env.VITE_CATALOG_SOURCE === 'api' ? 'api' : 'local'
export class CatalogApiError extends Error {
  readonly status: number
  readonly detail: string
  constructor(status: number, message: string, detail = '') { super(message); this.status = status; this.detail = detail }
}

type ApiOption = Omit<Variant, 'price' | 'compareAt'> & { priceMinor: number; compareAtMinor: number | null; order: number }
type ApiPhoto = Omit<ProductPhoto, 'source'> & { url: string; order: number }
type ApiNote = ManagedProduct['scentNotes'][number] & { order: number }
export interface ApiProduct {
  id: string; slug: string; nameAr: string; nameEn: string; descriptionAr: string; descriptionEn: string
  taglineAr: string | null; taglineEn: string | null; storyAr: string | null; storyEn: string | null
  kind: Item['kind']; status?: ProductStatus; options: ApiOption[]; scentNotes: ApiNote[]; gallery: ApiPhoto[]
  recommendation: { families: Item['families']; for: Item['for']; strength: Item['strength']; time: Item['time'] }
  display: { shape: Item['shape']; liquid: Item['liquid']; latin: string | null; legacyWasMinor: number | null }
  currency: 'ILS'; revision?: number; createdAt?: string; updatedAt?: string
}
export interface CatalogList { items: ApiProduct[]; total: number; page: number; limit: number }

function assertProductRecord(value: unknown): asserts value is ApiProduct {
  const row = value as ApiProduct | null
  if (!row || typeof row.id !== 'string' || typeof row.slug !== 'string' || typeof row.nameAr !== 'string' || typeof row.nameEn !== 'string' || typeof row.descriptionAr !== 'string' || typeof row.descriptionEn !== 'string' || !Array.isArray(row.options) || !Array.isArray(row.scentNotes) || !Array.isArray(row.gallery) || !row.recommendation || !row.display || row.currency !== 'ILS' || row.options.some(x => !x || typeof x.id !== 'string' || !Number.isSafeInteger(x.priceMinor) || x.priceMinor <= 0 || x.compareAtMinor !== null && (!Number.isSafeInteger(x.compareAtMinor) || x.compareAtMinor <= x.priceMinor)) || row.gallery.some(x => !x || typeof x.url !== 'string') || row.scentNotes.some(x => !x || typeof x.id !== 'string')) throw new CatalogApiError(0, 'invalid-response')
}

async function readResponse<T>(response: Response): Promise<T> {
  if (!response.ok) {
    const detail = await response.json().catch(() => null) as { message?: unknown } | null
    const message = typeof detail?.message === 'string' ? detail.message.slice(0, 250) : 'connection'
    throw new CatalogApiError(response.status, response.status === 401 ? 'session' : response.status === 409 ? 'conflict' : message, message)
  }
  try { return await response.json() as T } catch { throw new CatalogApiError(0, 'invalid-response') }
}

export async function publicList(query = ''): Promise<CatalogList> {
  const response = await fetch(`${apiBase}/api/v1/products${query}`).catch(() => { throw new CatalogApiError(0, 'connection') })
  const raw = await readResponse<CatalogList>(response)
  if (!Array.isArray(raw.items) || !Number.isSafeInteger(raw.total)) throw new CatalogApiError(0, 'invalid-response')
  raw.items.forEach(assertProductRecord)
  return raw
}
export async function adminList(query = ''): Promise<CatalogList> {
  const response = await adminRequest(`/admin/products${query}`).catch(() => { throw new CatalogApiError(0, 'connection') })
  const raw = await readResponse<CatalogList>(response)
  if (!Array.isArray(raw.items) || !Number.isSafeInteger(raw.total)) throw new CatalogApiError(0, 'invalid-response')
  raw.items.forEach(assertProductRecord)
  return raw
}
export async function allProducts(admin: boolean): Promise<ApiProduct[]> {
  const rows: ApiProduct[] = []
  for (let page = 1; page <= 50; page++) {
    const result = await (admin ? adminList : publicList)(`?page=${page}&limit=100`)
    rows.push(...result.items)
    if (rows.length >= result.total) return rows
    if (!result.items.length || result.total > 5000) break
  }
  throw new CatalogApiError(0, 'catalog-too-large')
}
export async function adminProduct(id: string): Promise<ApiProduct> {
  const response = await adminRequest(`/admin/products/${encodeURIComponent(id)}`).catch(() => { throw new CatalogApiError(0, 'connection') })
  const row = await readResponse<ApiProduct>(response)
  assertProductRecord(row)
  return row
}
export async function adminWrite(path: string, method: 'POST' | 'PATCH', body: unknown): Promise<ApiProduct> {
  const response = await adminRequest(path, { method, body: JSON.stringify(body) }).catch(() => { throw new CatalogApiError(0, 'connection') })
  const row = await readResponse<ApiProduct>(response)
  assertProductRecord(row)
  return row
}

export function fromApi(row: ApiProduct, admin = false): ManagedProduct {
  assertProductRecord(row)
  const variants: Variant[] = [...row.options].sort((a, b) => a.order - b.order).map(x => ({ id: x.id, sku: x.sku, type: x.type, label: x.label, price: x.priceMinor / 100, compareAt: x.compareAtMinor === null ? null : x.compareAtMinor / 100, enabled: x.enabled, default: x.default, demo: x.demo }))
  const gallery: ProductPhoto[] = [...row.gallery].sort((a, b) => a.order - b.order).map(x => ({ id: x.id, source: 'remote', url: x.url, altAr: x.altAr, altEn: x.altEn, primary: x.primary }))
  const scentNotes = [...row.scentNotes].sort((a, b) => a.order - b.order).map(x => ({ id: x.id, ar: x.ar, en: x.en, stage: x.stage }))
  const legacy = scentNotesToLegacy(scentNotes)
  const data: Item = {
    slug: row.slug, name: row.nameAr, nameEn: row.nameEn, latin: row.display.latin || row.nameEn,
    kind: row.kind, image: gallery.find(x => x.primary)?.url ?? '',
    description: row.descriptionAr, descriptionEn: row.descriptionEn, taglineAr: row.taglineAr ?? '', tagline: row.taglineEn ?? '',
    storyAr: row.storyAr ?? '', storyEn: row.storyEn ?? '', variants, gallery, scentNotes, ...legacy,
    for: row.recommendation.for, families: row.recommendation.families, strength: row.recommendation.strength, time: row.recommendation.time,
    sizes: toSizes(variants), shape: row.display.shape, liquid: row.display.liquid,
    ...(row.display.legacyWasMinor !== null ? { was: row.display.legacyWasMinor / 100 } : {}),
  }
  return { id: row.id, revision: admin ? row.revision : undefined, slug: row.slug, name: row.nameAr, nameEn: row.nameEn, kind: row.kind,
    description: row.descriptionAr, descriptionEn: row.descriptionEn, taglineAr: row.taglineAr ?? '', taglineEn: row.taglineEn ?? '',
    storyAr: row.storyAr ?? '', storyEn: row.storyEn ?? '', scentNotes, status: admin ? row.status ?? 'draft' : 'published',
    updatedAt: row.updatedAt ?? null, data, variants, gallery }
}

export function toMinor(value: number, positive = true): number {
  const minor = value * 100
  if (!Number.isFinite(value) || value < 0 || positive && value === 0 || !Number.isSafeInteger(Math.round(minor)) || Math.abs(minor - Math.round(minor)) > 1e-7) throw new Error('invalid-price')
  return Math.round(minor)
}
export function permanentImage(url: string): boolean {
  if (url.startsWith('/') && !url.startsWith('//')) return url.length > 1 && !url.includes('..') && !/[?#]/.test(url)
  try { const parsed = new URL(url); return parsed.protocol === 'https:' && !parsed.username && !parsed.password } catch { return false }
}
export function toApiBody(row: ManagedProduct) {
  const gallery = row.gallery.map((photo, order) => {
    if (photo.source === 'local' || !photo.url || !permanentImage(photo.url)) throw new Error('local-image')
    return { id: photo.id, url: photo.url, altAr: photo.altAr, altEn: photo.altEn, primary: photo.primary, order }
  })
  return {
    nameAr: row.name, nameEn: row.nameEn, descriptionAr: row.description, descriptionEn: row.descriptionEn,
    taglineAr: row.taglineAr || null, taglineEn: row.taglineEn || null, storyAr: row.storyAr || null, storyEn: row.storyEn || null,
    kind: row.kind, options: row.variants.map((x, order) => ({ id: x.id, sku: x.sku, type: x.type, label: x.label, priceMinor: toMinor(x.price), compareAtMinor: x.compareAt === null ? null : toMinor(x.compareAt), enabled: x.enabled, default: x.default, demo: x.demo, order })),
    scentNotes: row.scentNotes.map((x, order) => ({ ...x, order })), gallery,
    recommendation: { families: row.data?.families ?? [], for: row.data?.for ?? [], strength: row.data?.strength ?? null, time: row.data?.time ?? [] },
    display: { shape: row.data?.shape ?? null, liquid: row.data?.liquid ?? null, latin: row.data?.latin ?? null, legacyWasMinor: row.data?.was === undefined ? null : toMinor(row.data.was, false) },
  }
}
