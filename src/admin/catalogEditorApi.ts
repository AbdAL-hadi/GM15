import { adminWrite, toApiBody, type ApiProduct } from '../thetia/catalogApi'
import type { ManagedProduct, ProductStatus } from '../thetia/catalogStore'

export async function saveApiProduct(form: ManagedProduct, original?: ManagedProduct): Promise<ApiProduct> {
  const body = toApiBody(form)
  if (!original) return adminWrite('/admin/products', 'POST', { id: form.slug, slug: form.slug, ...body })
  if (!original.id || !original.revision) throw new Error('missing-revision')
  let current: ApiProduct = { id: original.id, revision: original.revision, status: original.status } as ApiProduct
  const transition = async (action: 'publish' | 'unpublish' | 'archive' | 'restore') => {
    current = await adminWrite(`/admin/products/${encodeURIComponent(original.id!)}/${action}`, 'POST', { revision: current.revision })
  }
  const patch = async () => {
    current = await adminWrite(`/admin/products/${encodeURIComponent(original.id!)}`, 'PATCH', { revision: current.revision, ...body })
  }
  const before = original.status
  const after: ProductStatus = form.status
  if (before === 'published' && after === 'draft') await transition('unpublish')
  if (before === 'published' && after === 'archived') await transition('archive')
  if (before === 'archived' && after !== 'archived') await transition('restore')
  await patch()
  if (after === 'published' && current.status === 'draft') await transition('publish')
  if (after === 'archived' && current.status === 'draft') await transition('archive')
  return current
}
