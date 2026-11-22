import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common'
import type { Connection, SortOrder } from 'mongoose'
import { MONGO_CONNECTION } from '../database/database.tokens'
import type { CreateProductDto, ImportProductDto, ProductQueryDto, ProductWriteDto, PublicProductQueryDto } from './product.dto'
import { applyPatch, assertProduct, newDraft } from './product.rules'
import { productModel } from './product.schema'
import type { ProductRecord, Status } from './product.types'

type ListQuery = ProductQueryDto | PublicProductQueryDto
const editableFields = ['nameAr', 'nameEn', 'descriptionAr', 'descriptionEn', 'taglineAr', 'taglineEn', 'storyAr', 'storyEn', 'kind', 'options', 'scentNotes', 'gallery', 'recommendation', 'display'] as const
const publicFields = ['id', 'slug', 'nameAr', 'nameEn', 'descriptionAr', 'descriptionEn', 'taglineAr', 'taglineEn', 'storyAr', 'storyEn', 'kind', 'options', 'scentNotes', 'gallery', 'recommendation', 'display', 'currency'] as const
const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const skuKeys = (record: ProductRecord) => record.options.map(option => option.sku.trim().toLowerCase()).filter(Boolean)
const indexedSkuKeys = (record: ProductRecord) => { const keys = skuKeys(record); return keys.length ? { skuKeys: keys } : {} }

function safeRecord(record: ProductRecord): ProductRecord {
  return {
    id: record.id, slug: record.slug, nameAr: record.nameAr, nameEn: record.nameEn,
    descriptionAr: record.descriptionAr, descriptionEn: record.descriptionEn,
    taglineAr: record.taglineAr, taglineEn: record.taglineEn, storyAr: record.storyAr, storyEn: record.storyEn,
    kind: record.kind, status: record.status, options: record.options, scentNotes: record.scentNotes,
    gallery: record.gallery, recommendation: record.recommendation, display: record.display,
    currency: record.currency, revision: record.revision, createdAt: record.createdAt, updatedAt: record.updatedAt,
  }
}

function publicRecord(record: ProductRecord) {
  const safe = safeRecord(record)
  const output = Object.fromEntries(publicFields.map(key => [key, safe[key]]))
  output.options = safe.options.filter(option => option.enabled)
  return output
}

function mongoConflict(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 11000
}
function mongoConflictMessage(error: unknown): string {
  const field = typeof error === 'object' && error !== null && 'keyPattern' in error && error.keyPattern && typeof error.keyPattern === 'object'
    ? Object.keys(error.keyPattern)[0] : undefined
  if (field === 'skuKeys') return 'SKU index conflict; check SKU values or legacy empty-key records'
  if (field === 'id') return 'Product ID already exists'
  if (field === 'slug') return 'Product slug already exists'
  return 'Product ID, slug or SKU already exists'
}

@Injectable()
export class ProductsService {
  constructor(@Inject(MONGO_CONNECTION) private readonly connection: Connection | null) {}

  private model() {
    if (!this.connection || this.connection.readyState !== 1) throw new ServiceUnavailableException('Database connection is unavailable')
    return productModel(this.connection)
  }

  private filter(query: ListQuery, publicOnly: boolean): Record<string, unknown> {
    const filter: Record<string, unknown> = publicOnly ? { status: 'published' } : {}
    if (query.kind) filter.kind = query.kind
    if (!publicOnly && 'status' in query && query.status) filter.status = query.status
    const search = query.search?.trim()
    if (search) {
      const text = new RegExp(escapeRegex(search), 'i')
      filter.$or = [{ nameAr: text }, { nameEn: text }, { slug: text }, { 'options.sku': text }]
    }
    return filter
  }

  private sort(query: ListQuery): Record<string, SortOrder> {
    switch (query.sort) {
      case 'oldest': return { createdAt: 1, id: 1 }
      case 'updated': return { updatedAt: -1, id: 1 }
      case 'nameAr': return { nameAr: 1, id: 1 }
      case 'nameEn': return { nameEn: 1, id: 1 }
      default: return { createdAt: -1, id: 1 }
    }
  }

  async list(query: ListQuery, publicOnly: boolean) {
    const model = this.model()
    const page = query.page ?? 1
    const limit = query.limit ?? 20
    const filter = this.filter(query, publicOnly)
    const [total, rows] = await Promise.all([
      model.countDocuments(filter),
      model.find(filter).sort(this.sort(query)).skip((page - 1) * limit).limit(limit).lean().exec(),
    ])
    return { items: rows.map(row => publicOnly ? publicRecord(row) : safeRecord(row)), total, page, limit }
  }

  async get(id: string, publicOnly: boolean) {
    const filter = publicOnly ? { slug: id, status: 'published' as Status } : { id }
    const row = await this.model().findOne(filter).lean().exec()
    if (!row) throw new NotFoundException('Product not found')
    return publicOnly ? publicRecord(row) : safeRecord(row)
  }

  async create(body: CreateProductDto) {
    const draft = newDraft(body)
    const model = this.model()
    if (await model.exists({ $or: [{ id: draft.id }, { slug: draft.slug }, ...skuKeys(draft).map(value => ({ 'options.sku': new RegExp(`^${escapeRegex(value)}$`, 'i') }))] })) throw new ConflictException('Product ID, slug or SKU already exists')
    try {
      const row = await model.create({ ...draft, ...indexedSkuKeys(draft) })
      return safeRecord(row.toObject())
    } catch (error) {
      if (mongoConflict(error)) throw new ConflictException(mongoConflictMessage(error))
      throw error
    }
  }

  async importOne(body: ImportProductDto) {
    if (!body.id || !body.slug) throw new BadRequestException('Import requires stable product ID and slug')
    const product = { ...newDraft(body), status: body.status }
    assertProduct(product, true)
    const model = this.model()
    const sku = skuKeys(product)
    if (await model.exists({ $or: [{ id: product.id }, { slug: product.slug }, ...sku.map(value => ({ 'options.sku': new RegExp(`^${escapeRegex(value)}$`, 'i') }))] })) throw new ConflictException('Product ID, slug or SKU already exists')
    try {
      const row = await model.create({ ...product, ...indexedSkuKeys(product) })
      return safeRecord(row.toObject())
    } catch (error) {
      if (mongoConflict(error)) throw new ConflictException(mongoConflictMessage(error))
      throw error
    }
  }

  private async current(id: string): Promise<ProductRecord> {
    const row = await this.model().findOne({ id }).lean().exec()
    if (!row) throw new NotFoundException('Product not found')
    return row
  }

  private async replace(current: ProductRecord, revision: number, next: ProductRecord) {
    const fields = Object.fromEntries(editableFields.map(key => [key, next[key]]))
    const row = await this.model().findOneAndUpdate(
      { id: current.id, revision },
      { $set: { ...fields, status: next.status, ...indexedSkuKeys(next) }, ...(skuKeys(next).length ? {} : { $unset: { skuKeys: 1 } }), $inc: { revision: 1 } },
      { returnDocument: 'after', runValidators: true },
    ).lean().exec().catch(error => { if (mongoConflict(error)) throw new ConflictException(mongoConflictMessage(error)); throw error })
    if (!row) throw new ConflictException('Product changed; reload before saving')
    return safeRecord(row)
  }

  async patch(id: string, revision: number, body: ProductWriteDto) {
    const current = await this.current(id)
    if (current.revision !== revision) throw new ConflictException('Product changed; reload before saving')
    const next = applyPatch(current, body)
    return this.replace(current, revision, next)
  }

  async transition(id: string, revision: number, action: 'publish' | 'archive' | 'restore' | 'unpublish') {
    const current = await this.current(id)
    if (current.revision !== revision) throw new ConflictException('Product changed; reload before saving')
    const status: Status = action === 'publish' ? 'published' : action === 'archive' ? 'archived' : 'draft'
    if (action === 'restore' && current.status !== 'archived') throw new BadRequestException('Only archived products can be restored')
    if (action === 'unpublish' && current.status !== 'published') throw new BadRequestException('Only published products can be unpublished')
    if (action === 'publish' && current.status !== 'draft') throw new BadRequestException('Only drafts can be published')
    if (action === 'archive' && current.status === 'archived') throw new BadRequestException('Product is already archived')
    const next = { ...current, status }
    assertProduct(next)
    return this.replace(current, revision, next)
  }
}
