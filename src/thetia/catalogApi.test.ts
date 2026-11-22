import { describe, expect, it, vi } from 'vitest'
import { strFromU8, unzipSync } from 'fflate'
import { adminList, fromApi, toApiBody, toMinor, type ApiProduct } from './catalogApi'
import { backupCatalog, planCatalogTransfer } from '../admin/catalogTransfer'
import { adminCatalogStore, publicCatalogStore } from './apiCatalogStore'

const product: ApiProduct = {
  id: 'ward', slug: 'ward', nameAr: 'ورد', nameEn: 'WARD', descriptionAr: 'وصف', descriptionEn: 'Description',
  taglineAr: 'عبارة', taglineEn: null, storyAr: null, storyEn: 'Story', kind: 'perfume', status: 'published',
  options: [{ id: 'ward-50', sku: 'WARD-50', type: 'size', label: '50 ml', priceMinor: 15925, compareAtMinor: 17950, enabled: true, default: true, demo: true, order: 0 }],
  scentNotes: [{ id: 'rose', ar: 'ورد', en: 'Rose', stage: 'heart', order: 0 }],
  gallery: [{ id: 'photo-ward', url: 'https://example.com/ward.jpg', altAr: 'زجاجة ورد', altEn: 'Ward bottle', primary: true, order: 0 }],
  recommendation: { families: ['floral'], for: ['unisex'], strength: null, time: [] },
  display: { shape: null, liquid: null, latin: 'WARD', legacyWasMinor: null }, currency: 'ILS', revision: 2,
}

describe('catalog API adapter and transfer planning', () => {
  it('converts exact ILS cents and preserves stable identifiers and optional classification', () => {
    expect(toMinor(159.25)).toBe(15925)
    expect(() => toMinor(159.251)).toThrow('invalid-price')
    expect(() => toMinor(0)).toThrow('invalid-price')
    expect(() => toMinor(-1, false)).toThrow('invalid-price')
    const row = fromApi(product, true)
    expect(row.id).toBe('ward')
    expect(row.revision).toBe(2)
    expect(row.variants[0]?.price).toBe(159.25)
    expect(row.scentNotes[0]).toMatchObject({ id: 'rose', stage: 'heart' })
    expect(row.data?.strength).toBeNull()
    expect(toApiBody(row)).toMatchObject({ options: [{ id: 'ward-50', priceMinor: 15925, compareAtMinor: 17950, demo: true }], recommendation: { strength: null } })
  })
  it('separates public product fields and refuses browser-only image references', () => {
    const publicRow = fromApi({ ...product, status: undefined, revision: undefined }, false)
    expect(publicRow.revision).toBeUndefined()
    expect(publicRow.status).toBe('published')
    expect(() => toApiBody({ ...publicRow, gallery: [{ id: 'local-photo', source: 'local', altAr: 'x', altEn: 'x', primary: true }] })).toThrow('local-image')
  })
  it('makes import idempotent and marks conflicts and local photos for review', () => {
    const local = fromApi(product, true)
    expect(planCatalogTransfer([local], [], 'saved').rows[0]?.state).toBe('new')
    expect(planCatalogTransfer([local], [product], 'saved').rows[0]?.state).toBe('unchanged')
    expect(planCatalogTransfer([{ ...local, description: 'Changed' }], [product], 'saved').rows[0]?.state).toBe('conflict')
    expect(planCatalogTransfer([{ ...local, gallery: [{ id: 'local', source: 'local', altAr: 'a', altEn: 'b', primary: true }] }], [], 'saved').rows[0]?.state).toBe('invalid')
    const other = { ...product, id: 'another', slug: 'another' }
    expect(planCatalogTransfer([local], [other], 'saved').rows[0]?.state).toBe('conflict')
    const draft = { ...local, id: 'local-draft', slug: 'local-draft', status: 'draft' as const, data: null, variants: [], gallery: [] }
    const importedDraft: ApiProduct = { ...product, ...toApiBody(draft), id: draft.id, slug: draft.slug, status: 'draft' }
    expect(planCatalogTransfer([draft], [importedDraft], 'saved').rows[0]?.state).toBe('unchanged')
    const nextDraft = { ...draft, id: 'next-draft', slug: 'next-draft', variants: [{ ...local.variants[0], id: 'next-option', sku: '' }] }
    const partial = planCatalogTransfer([draft, nextDraft], [importedDraft], 'saved')
    expect(partial.rows.map(row => row.state)).toEqual(['unchanged', 'new'])
    expect(partial.count).toEqual({ create: 1, skip: 1, pending: 0 })
  })
  it('backs up readable local catalog as a versioned ZIP without changing storage', async () => {
    const getItem = vi.fn(() => null)
    const setItem = vi.fn()
    vi.stubGlobal('localStorage', { getItem, setItem })
    try {
      const zip = unzipSync(await backupCatalog())
      const manifest = JSON.parse(strFromU8(zip['catalog.json']!)) as { version: number; products: unknown[]; source: string }
      expect(manifest.version).toBe(1)
      expect(manifest.source).toBe('seed')
      expect(manifest.products.length).toBeGreaterThan(0)
      expect(setItem).not.toHaveBeenCalled()
    } finally { vi.unstubAllGlobals() }
  })
  it('refuses to claim a complete backup when local storage is corrupt', async () => {
    vi.stubGlobal('localStorage', { getItem: () => '{broken', setItem: vi.fn() })
    try { await expect(backupCatalog()).rejects.toThrow('cannot be read safely') }
    finally { vi.unstubAllGlobals() }
  })
  it('keeps public and admin snapshots separate and never fills a failed API read with local seed', async () => {
    const fetchMock = vi.fn(async (url: string) => new Response(JSON.stringify(url.includes('/admin/') ? { items: [product], total: 1, page: 1, limit: 100 } : { items: [], total: 0, page: 1, limit: 100 }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
    vi.stubGlobal('fetch', fetchMock)
    try {
      await Promise.all([publicCatalogStore.refresh(), adminCatalogStore.refresh()])
      expect(publicCatalogStore.getSnapshot()).toMatchObject({ rows: [], status: 'ready', stale: false })
      expect(adminCatalogStore.getSnapshot().rows[0]?.status).toBe('published')
      fetchMock.mockImplementation(async () => { throw new Error('offline') })
      await publicCatalogStore.refresh()
      expect(publicCatalogStore.getSnapshot()).toMatchObject({ rows: [], status: 'error', stale: false })
    } finally { vi.unstubAllGlobals() }
  })
  it('surfaces an expired admin session as HTTP 401', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ message: 'Unauthorized' }), { status: 401 })))
    try { await expect(adminList('?page=1')).rejects.toMatchObject({ status: 401, message: 'session' }) }
    finally { vi.unstubAllGlobals() }
  })
})
