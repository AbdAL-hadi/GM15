import { strToU8, zipSync } from 'fflate'
import { getImage } from '../thetia/imageStore'
import { readLocalCatalog, validateProduct, type ManagedProduct } from '../thetia/catalogStore'
import { adminWrite, allProducts, CatalogApiError, toApiBody, type ApiProduct } from '../thetia/catalogApi'

export type TransferState = 'new' | 'unchanged' | 'conflict' | 'invalid' | 'failed'
export interface TransferRow { product: ManagedProduct; state: TransferState; issue: string }
export interface TransferPlan { rows: TransferRow[]; source: 'saved' | 'seed'; count: { create: number; skip: number; pending: number } }

function localSource() {
  const local = readLocalCatalog()
  if (local.error) throw new Error(local.error)
  return local
}
function filename(id: string, type: string) {
  const ext = type === 'image/png' ? 'png' : type === 'image/webp' ? 'webp' : 'jpg'
  return `images/${id.replace(/[^a-zA-Z0-9_-]/g, '_')}.${ext}`
}
function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`
  if (value && typeof value === 'object') return `{${Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([key, entry]) => `${JSON.stringify(key)}:${stableJson(entry)}`).join(',')}}`
  return JSON.stringify(value)
}
export async function backupCatalog(): Promise<Uint8Array> {
  const local = localSource()
  const images: Record<string, Uint8Array> = {}
  const manifest: { id: string; file: string; type: string }[] = []
  for (const id of new Set(local.products.flatMap(row => row.gallery.filter(photo => photo.source === 'local').map(photo => photo.id)))) {
    const blob = await getImage(id)
    if (!blob) throw new Error(`Local image ${id} is missing; backup is incomplete`)
    const file = filename(id, blob.type)
    images[file] = new Uint8Array(await blob.arrayBuffer())
    manifest.push({ id, file, type: blob.type })
  }
  return zipSync({
    'catalog.json': strToU8(JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), source: local.raw === null ? 'seed' : 'saved', products: local.products, images: manifest }, null, 2)),
    ...(local.raw === null ? {} : { 'catalog-original.json': strToU8(local.raw) }),
    ...images,
  }, { level: 6 })
}

export function planCatalogTransfer(local: ManagedProduct[], server: ApiProduct[], source: 'saved' | 'seed'): TransferPlan {
  const byId = new Map(server.map(row => [row.id, row]))
  const bySlug = new Map(server.map(row => [row.slug, row]))
  const skuOwner = new Map(server.flatMap(row => row.options.filter(option => option.sku.trim()).map(option => [option.sku.trim().toLowerCase(), row.id] as const)))
  const localIds = local.map(row => row.id || row.slug)
  const localSlugs = local.map(row => row.slug)
  const localSkus = local.flatMap(row => row.variants.filter(option => option.sku.trim()).map(option => ({ sku: option.sku.trim().toLowerCase(), id: row.id || row.slug })))
  const rows: TransferRow[] = local.map(product => {
    try {
      if (!product.slug || !product.name.trim() || !product.description.trim() || !product.nameEn.trim() || !product.descriptionEn.trim()) return { product, state: 'invalid', issue: 'Missing required name, description or slug in Arabic/English' }
      if (localIds.filter(id => id === (product.id || product.slug)).length > 1 || localSlugs.filter(slug => slug === product.slug).length > 1) return { product, state: 'conflict', issue: 'Duplicate product ID or slug in local catalog' }
      if (product.variants.some(option => option.sku.trim() && localSkus.filter(row => row.sku === option.sku.trim().toLowerCase()).length > 1)) return { product, state: 'conflict', issue: 'Duplicate SKU in local catalog' }
      const validationIssue = validateProduct(product, [product], product.slug)
      if (validationIssue) return { product, state: 'invalid', issue: `Local product validation: ${validationIssue}` }
      if (product.gallery.some(photo => photo.source === 'local')) return { product, state: 'invalid', issue: 'Local IndexedDB image needs a later shared upload' }
      const body = toApiBody(product)
      if (product.status === 'published' && (!body.gallery.some(photo => photo.primary) || !body.options.some(option => option.enabled && option.default))) return { product, state: 'invalid', issue: 'Published product lacks a permanent primary image or enabled default option' }
      const id = product.id || product.slug
      const sameId = byId.get(id)
      const sameSlug = bySlug.get(product.slug)
      if (sameId || sameSlug) {
        if (!sameId || sameId.slug !== product.slug || sameSlug?.id !== id) return { product, state: 'conflict', issue: 'Product ID or slug belongs to another server product' }
        const existing = Object.fromEntries(Object.keys(body).map(key => [key, sameId[key as keyof ApiProduct]]))
        return stableJson({ ...existing, status: sameId.status }) === stableJson({ ...body, status: product.status })
          ? { product, state: 'unchanged', issue: 'Same product already exists' }
          : { product, state: 'conflict', issue: 'Server product differs; manual review required' }
      }
      const conflictingSku = body.options.find(option => option.sku.trim() && skuOwner.has(option.sku.trim().toLowerCase()))
      return conflictingSku ? { product, state: 'conflict', issue: `SKU ${conflictingSku.sku} already belongs to a server product` } : { product, state: 'new', issue: '' }
    } catch (error) { return { product, state: 'invalid', issue: error instanceof Error ? error.message : 'Invalid product data' } }
  })
  return { rows, source, count: { create: rows.filter(row => row.state === 'new').length, skip: rows.filter(row => row.state === 'unchanged').length, pending: rows.filter(row => row.state === 'conflict' || row.state === 'invalid' || row.state === 'failed').length } }
}

export async function previewCatalogTransfer(): Promise<TransferPlan> {
  const local = localSource()
  const server = await allProducts(true)
  return planCatalogTransfer(local.products, server, local.raw === null ? 'seed' : 'saved')
}
export async function importOne(product: ManagedProduct): Promise<TransferRow> {
  const latest = await allProducts(true)
  const before = planCatalogTransfer([product], latest, 'saved').rows[0]
  if (before.state !== 'new') return before
  try {
    await adminWrite('/admin/products/import', 'POST', { id: product.id || product.slug, slug: product.slug, status: product.status, ...toApiBody(product) })
    return { product, state: 'unchanged', issue: 'Imported successfully' }
  } catch (error) {
    // An unclear network response can mean the write succeeded. Re-read before any retry.
    try {
      const after = planCatalogTransfer([product], await allProducts(true), 'saved').rows[0]
      if (after.state !== 'new') return after
    } catch { /* keep the original error */ }
    if (error instanceof CatalogApiError) return { product, state: error.status === 409 ? 'conflict' : error.status === 400 ? 'invalid' : 'failed', issue: error.status === 409 ? `Server conflict: ${error.detail || 'product ID, slug, SKU or index'}` : error.status === 400 ? `Server validation: ${error.detail || 'invalid product data'}` : error.status === 401 ? 'Admin session expired; sign in again' : error.status === 0 ? 'Network failure; check server before retry' : `Server error ${error.status}: ${error.detail || 'request failed'}` }
    return { product, state: 'failed', issue: error instanceof Error ? error.message : 'Import failed' }
  }
}
