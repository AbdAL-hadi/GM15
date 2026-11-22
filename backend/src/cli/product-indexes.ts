import { connect, disconnect } from 'mongoose'
import { loadEnv } from '../config/env'
import { productModel } from '../products/product.schema'

async function main(): Promise<void> {
  const config = loadEnv()
  if (!config.mongodbUri) throw new Error('MONGODB_URI is not configured')
  try {
    const mongoose = await connect(config.mongodbUri, { autoIndex: false, serverSelectionTimeoutMS: 5000, connectTimeoutMS: 5000 })
    const model = productModel(mongoose.connection)
    let conflicts = false
    for (const field of ['id', 'slug'] as const) {
      const duplicates = await model.aggregate<{ _id: string; products: { id: string; slug: string; nameAr: string }[] }>([
        { $group: { _id: `$${field}`, count: { $sum: 1 }, products: { $push: { id: '$id', slug: '$slug', nameAr: '$nameAr' } } } },
        { $match: { count: { $gt: 1 } } },
      ]).exec()
      for (const duplicate of duplicates) {
        conflicts = true
        console.error(`Duplicate ${field}: ${duplicate._id}; products: ${JSON.stringify(duplicate.products)}`)
      }
    }
    const skuDuplicates = await model.aggregate<{ _id: string; products: { id: string; slug: string; nameAr: string }[] }>([
      { $unwind: '$options' },
      { $project: { sku: { $toLower: { $trim: { input: '$options.sku' } } }, id: 1, slug: 1, nameAr: 1 } },
      { $match: { sku: { $ne: '' } } },
      { $group: { _id: '$sku', products: { $addToSet: { id: '$id', slug: '$slug', nameAr: '$nameAr' } } } },
      { $match: { 'products.1': { $exists: true } } },
    ]).exec()
    for (const duplicate of skuDuplicates) {
      conflicts = true
      console.error(`Duplicate SKU: ${duplicate._id}; products: ${JSON.stringify(duplicate.products)}`)
    }
    if (conflicts) throw new Error('Product index conflicts require manual review')
    await model.createIndexes()
    console.log('Product indexes created or verified.')
  } catch (error) {
    if (error instanceof Error && error.message === 'Product index conflicts require manual review') throw error
    throw new Error('Could not create product indexes; check connection and permissions')
  } finally {
    await disconnect()
  }
}

void main().catch(error => { console.error(error instanceof Error ? error.message : 'Could not create product indexes'); process.exitCode = 1 })
