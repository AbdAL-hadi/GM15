import { Schema, type Connection, type Model } from 'mongoose'
import { audiences, families, kinds, noteStages, optionTypes, shapes, statuses, times, type ProductRecord } from './product.types'

export const PRODUCT_MODEL = 'CatalogProduct'
export const PRODUCT_COLLECTION = 'catalog_products'
const optionSchema = new Schema({
  id: { type: String, required: true }, sku: { type: String, default: '' },
  type: { type: String, enum: optionTypes, required: true }, label: { type: String, required: true },
  priceMinor: { type: Number, required: true }, compareAtMinor: { type: Number, default: null },
  enabled: { type: Boolean, required: true }, default: { type: Boolean, required: true }, demo: { type: Boolean, required: true }, order: { type: Number, required: true },
}, { _id: false, strict: 'throw' })
const noteSchema = new Schema({
  id: { type: String, required: true }, ar: { type: String, required: true }, en: { type: String, default: '' },
  stage: { type: String, enum: noteStages, required: true }, order: { type: Number, required: true },
}, { _id: false, strict: 'throw' })
const photoSchema = new Schema({
  id: { type: String, required: true }, url: { type: String, required: true },
  altAr: { type: String, required: true }, altEn: { type: String, required: true },
  primary: { type: Boolean, required: true }, order: { type: Number, required: true },
}, { _id: false, strict: 'throw' })
const recommendationSchema = new Schema({
  families: [{ type: String, enum: families }], for: [{ type: String, enum: audiences }],
  strength: { type: Number, enum: [1, 2, 3], default: null }, time: [{ type: String, enum: times }],
}, { _id: false, strict: 'throw' })
const displaySchema = new Schema({
  shape: { type: String, enum: shapes, default: null }, liquid: { type: String, default: null },
  latin: { type: String, default: null }, legacyWasMinor: { type: Number, default: null },
}, { _id: false, strict: 'throw' })
export const productSchema = new Schema<ProductRecord>({
  skuKeys: { type: [String], default: undefined },
  id: { type: String, required: true }, slug: { type: String, required: true },
  nameAr: { type: String, required: true }, nameEn: { type: String, required: true },
  descriptionAr: { type: String, required: true }, descriptionEn: { type: String, required: true },
  taglineAr: { type: String, default: null }, taglineEn: { type: String, default: null },
  storyAr: { type: String, default: null }, storyEn: { type: String, default: null },
  kind: { type: String, enum: kinds, required: true }, status: { type: String, enum: statuses, required: true },
  options: { type: [optionSchema], default: [] }, scentNotes: { type: [noteSchema], default: [] }, gallery: { type: [photoSchema], default: [] },
  recommendation: { type: recommendationSchema, required: true }, display: { type: displaySchema, required: true },
  currency: { type: String, enum: ['ILS'], required: true }, revision: { type: Number, required: true, min: 1 },
}, { collection: PRODUCT_COLLECTION, timestamps: true, versionKey: false, autoIndex: false, strict: 'throw' })
productSchema.index({ id: 1 }, { unique: true, name: 'catalog_product_id_unique' })
productSchema.index({ slug: 1 }, { unique: true, name: 'catalog_product_slug_unique' })
productSchema.index({ skuKeys: 1 }, { unique: true, sparse: true, name: 'catalog_product_sku_unique' })
productSchema.index({ status: 1, kind: 1, createdAt: -1 }, { name: 'catalog_product_browse' })

export function productModel(connection: Connection): Model<ProductRecord> {
  return connection.models[PRODUCT_MODEL] as Model<ProductRecord> || connection.model<ProductRecord>(PRODUCT_MODEL, productSchema)
}
