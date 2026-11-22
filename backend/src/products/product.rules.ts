import { BadRequestException } from '@nestjs/common'
import { randomUUID } from 'node:crypto'
import { audiences, families, kinds, noteStages, optionTypes, shapes, times, type DisplaySettings, type ProductPhoto, type ProductRecord, type PurchaseOption, type RecommendationTags, type ScentNote } from './product.types'
import type { CreateProductDto, ProductWriteDto } from './product.dto'

export const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const idPattern = /^[A-Za-z0-9_-]{1,512}$/
const fail = (message: string): never => { throw new BadRequestException(message) }
const unique = (values: string[]) => new Set(values).size === values.length
const normalized = (value: string) => value.trim().toLocaleLowerCase()
const priced = (value: number) => Number.isSafeInteger(value) && value > 0
export const validImageUrl = (url: string): boolean => {
  if (url.startsWith('/') && !url.startsWith('//')) return !/[?#]/.test(url) && !url.includes('..') && url.length <= 2048
  try { const parsed = new URL(url); return parsed.protocol === 'https:' && !parsed.username && !parsed.password && url.length <= 2048 }
  catch { return false }
}
export const orderedOptions = (rows: ProductWriteDto['options']): PurchaseOption[] => (rows ?? []).map((row, order) => ({ ...row, compareAtMinor: row.compareAtMinor ?? null, order }))
export const orderedNotes = (rows: ProductWriteDto['scentNotes']): ScentNote[] => (rows ?? []).map((row, order) => ({ ...row, order }))
export const orderedPhotos = (rows: ProductWriteDto['gallery']): ProductPhoto[] => (rows ?? []).map((row, order) => ({ ...row, order }))
export const emptyRecommendation = (): RecommendationTags => ({ families: [], for: [], strength: null, time: [] })
export const emptyDisplay = (): DisplaySettings => ({ shape: null, liquid: null, latin: null, legacyWasMinor: null })

export function assertProduct(product: ProductRecord, newProduct = false): void {
  if (!idPattern.test(product.id) || !slugPattern.test(product.slug)) fail('Invalid product identifier')
  if (!product.nameAr.trim() || !product.descriptionAr.trim() || newProduct && (!product.nameEn.trim() || !product.descriptionEn.trim())) fail('Required product text is missing')
  if (!kinds.includes(product.kind)) fail('Invalid product type')
  const options = product.options
  if (!unique(options.map(x => x.id)) || options.some(x => !idPattern.test(x.id))) fail('Duplicate or invalid option ID')
  if (options.some(x => !x.label.trim() || !optionTypes.includes(x.type) || !priced(x.priceMinor) || x.compareAtMinor !== null && (!priced(x.compareAtMinor) || x.compareAtMinor <= x.priceMinor))) fail('Invalid purchase option')
  if (options.some(x => !x.demo && !x.sku.trim())) fail('SKU is required for new options')
  if (!unique(options.map(x => normalized(x.label))) || !unique(options.map(x => normalized(x.sku)).filter(Boolean))) fail('Duplicate option label or SKU')
  const active = options.filter(x => x.enabled)
  if (options.filter(x => x.default).length !== (active.length ? 1 : 0) || options.some(x => x.default && !x.enabled)) fail('Select one enabled default option')
  const notes = product.scentNotes
  if (notes.some(x => !idPattern.test(x.id) || !x.ar.trim() || !noteStages.includes(x.stage)) || !unique(notes.map(x => `${x.id}:${x.stage}`))) fail('Invalid or duplicate scent note')
  const gallery = product.gallery
  if (gallery.length > 8 || !unique(gallery.map(x => x.id)) || gallery.some(x => !idPattern.test(x.id) || !validImageUrl(x.url) || !x.altAr.trim() || !x.altEn.trim()) || gallery.length > 0 && gallery.filter(x => x.primary).length !== 1) fail('Invalid product gallery')
  const rec = product.recommendation
  if (!rec || !unique(rec.families) || !unique(rec.for) || !unique(rec.time) || rec.families.some(x => !families.includes(x)) || rec.for.some(x => !audiences.includes(x)) || rec.time.some(x => !times.includes(x)) || rec.strength !== null && ![1, 2, 3].includes(rec.strength)) fail('Invalid recommendation tags')
  const display = product.display
  if (!display || display.shape !== null && !shapes.includes(display.shape) || display.legacyWasMinor !== null && (!Number.isSafeInteger(display.legacyWasMinor) || display.legacyWasMinor < 0)) fail('Invalid display settings')
  if (product.status === 'published' && (!gallery.some(x => x.primary) || !active.length)) fail('Product is incomplete for publication')
}

export function newDraft(body: CreateProductDto): ProductRecord {
  const product = {
    id: body.id || randomUUID(), slug: body.slug || randomUUID(),
    nameAr: body.nameAr ?? '', nameEn: body.nameEn ?? '', descriptionAr: body.descriptionAr ?? '', descriptionEn: body.descriptionEn ?? '',
    taglineAr: body.taglineAr ?? null, taglineEn: body.taglineEn ?? null, storyAr: body.storyAr ?? null, storyEn: body.storyEn ?? null,
    kind: body.kind ?? 'perfume', status: 'draft' as const,
    options: orderedOptions(body.options), scentNotes: orderedNotes(body.scentNotes), gallery: orderedPhotos(body.gallery),
    recommendation: body.recommendation ? { ...emptyRecommendation(), ...body.recommendation } : emptyRecommendation(),
    display: body.display ? { ...emptyDisplay(), ...body.display } : emptyDisplay(),
    currency: 'ILS' as const, revision: 1, createdAt: new Date(), updatedAt: new Date(),
  }
  assertProduct(product, true)
  return product
}

export function applyPatch(current: ProductRecord, body: ProductWriteDto): ProductRecord {
  const next: ProductRecord = {
    ...current,
    nameAr: body.nameAr ?? current.nameAr, nameEn: body.nameEn ?? current.nameEn,
    descriptionAr: body.descriptionAr ?? current.descriptionAr, descriptionEn: body.descriptionEn ?? current.descriptionEn,
    taglineAr: body.taglineAr !== undefined ? body.taglineAr : current.taglineAr,
    taglineEn: body.taglineEn !== undefined ? body.taglineEn : current.taglineEn,
    storyAr: body.storyAr !== undefined ? body.storyAr : current.storyAr,
    storyEn: body.storyEn !== undefined ? body.storyEn : current.storyEn,
    kind: body.kind ?? current.kind,
    options: body.options !== undefined ? orderedOptions(body.options) : current.options,
    scentNotes: body.scentNotes !== undefined ? orderedNotes(body.scentNotes) : current.scentNotes,
    gallery: body.gallery !== undefined ? orderedPhotos(body.gallery) : current.gallery,
    recommendation: body.recommendation !== undefined ? { ...current.recommendation, ...body.recommendation } : current.recommendation,
    display: body.display !== undefined ? { ...current.display, ...body.display } : current.display,
  }
  assertProduct(next)
  return next
}
