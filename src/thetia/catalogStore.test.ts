import { afterEach, describe, expect, it, vi } from 'vitest'
import { currentItem, getProducts, proposeSlug, published, restore, saveProduct, saveProductWithImages, setProductStatus, validateProduct, type ManagedProduct } from './catalogStore'

const draft = (slug: string): ManagedProduct => ({ slug, name: 'تجربة', nameEn: 'Example', kind: 'perfume', description: 'وصف عربي', descriptionEn: 'English description', taglineAr: '', taglineEn: '', storyAr: '', storyEn: '', scentNotes: [], status: 'draft', updatedAt: null, data: null, variants: [], gallery: [] })
afterEach(() => vi.unstubAllGlobals())

describe('admin catalog', () => {
  it('restores a versioned snapshot and rejects corrupt or old data', () => {
    const rows = [draft('new-perfume')]
    expect(restore(JSON.stringify({ version: 1, products: rows }))).toEqual(rows)
    expect(restore('{')).toHaveLength(getProducts().length)
    expect(restore(JSON.stringify({ version: 0, products: rows }))).toHaveLength(getProducts().length)
    expect(restore(JSON.stringify({ version: 1, products: [{ ...rows[0], data: { slug: 'new-perfume', sizes: [null] } }] }))).toHaveLength(getProducts().length)
    const legacy = getProducts()[0]
    const migrated = restore(JSON.stringify({ version: 1, products: [{ ...legacy, variants: undefined, gallery: undefined, scentNotes: undefined, storyAr: undefined, storyEn: undefined }] }))
    expect(migrated[0].variants.map(v => [v.label, v.price])).toEqual(legacy.data?.sizes.map(v => [v.label, v.price]))
    expect(migrated[0].gallery[0].url).toBe(legacy.data?.image)
    expect(migrated[0].scentNotes).toHaveLength(legacy.scentNotes.length)
    expect(migrated[0].storyAr).toBe(legacy.storyAr)
  })
  it('validates slugs, required fields, and incomplete publishing', () => {
    expect(proposeSlug('New Scent!')).toBe('new-scent')
    expect(validateProduct(draft('bad slug'), [])).toBe('slug')
    expect(validateProduct(draft('jawa'), getProducts())).toBe('duplicate')
    expect(validateProduct({ ...draft('plain'), status: 'published' }, [])).toBe('incomplete')
    const existing = getProducts().find(x => x.slug === 'jawa')!
    expect(validateProduct({ ...existing, descriptionEn: '', storyEn: '' }, getProducts(), existing.slug)).toBeNull()
  })
  it('saves drafts without exposing them and archives/restores an existing product', () => {
    const storage = new Map<string, string>()
    vi.stubGlobal('localStorage', { setItem: (key: string, value: string) => storage.set(key, value) })
    expect(saveProduct(draft('unit-draft'))).toBeNull()
    expect(published(getProducts()).some(x => x.slug === 'unit-draft')).toBe(false)
    const original = getProducts().find(x => x.slug === 'jawa')!
    expect(setProductStatus('jawa', 'archived')).toBeNull()
    expect(published(getProducts()).some(x => x.slug === 'jawa')).toBe(false)
    expect(setProductStatus('jawa', 'draft')).toBeNull()
    expect(getProducts().find(x => x.slug === 'jawa')?.data?.image).toBe(original.data?.image)
    expect(storage.size).toBe(1)
  })
  it('keeps imported media and prices when editing copy, and reports storage failure', () => {
    const before = getProducts().find(x => x.slug === 'cloud')!
    vi.stubGlobal('localStorage', { setItem: () => { throw new Error('quota') } })
    expect(saveProduct({ ...before, nameEn: 'Cloud revised' }, 'cloud')).toBe('storage')
    expect(getProducts().find(x => x.slug === 'cloud')?.nameEn).toBe(before.nameEn)
    const storage = new Map<string, string>()
    vi.stubGlobal('localStorage', { setItem: (key: string, value: string) => storage.set(key, value) })
    expect(saveProduct({ ...before, nameEn: 'Cloud revised' }, 'cloud')).toBeNull()
    const after = getProducts().find(x => x.slug === 'cloud')!
    expect(after.data?.image).toBe(before.data?.image)
    expect(after.data?.sizes).toEqual(before.data?.sizes)
    expect(after.data?.notes).toEqual(before.data?.notes)
    expect(published(getProducts()).some(x => x.slug === 'cloud')).toBe(true)
  })
  it('does not commit a product when image storage fails', async () => {
    const before = getProducts().length
    vi.stubGlobal('indexedDB', undefined)
    const error = await saveProductWithImages(draft('image-failure'), new Map([['new-photo', {} as File]]))
    expect(error).toBe('image-storage')
    expect(getProducts()).toHaveLength(before)
  })
  it('saves edited story and stages without changing prices or product classification', () => {
    const before = getProducts().find(x => x.slug === 'shams')!
    const storage = new Map<string, string>()
    vi.stubGlobal('localStorage', { setItem: (key: string, value: string) => storage.set(key, value) })
    const edited = { ...before, storyAr: 'قصة جديدة', storyEn: '', scentNotes: [...before.scentNotes].reverse() }
    expect(saveProduct(edited, before.slug)).toBeNull()
    const after = getProducts().find(x => x.slug === before.slug)!
    expect(after.storyAr).toBe('قصة جديدة')
    expect(after.data?.notes).toEqual(edited.scentNotes.map(n => n.ar))
    expect(currentItem(before.slug)?.notes).toEqual(edited.scentNotes.map(n => n.ar))
    expect(after.data?.families).toEqual(before.data?.families)
    expect(after.data?.strength).toBe(before.data?.strength)
    expect(after.variants).toEqual(before.variants)
    expect(after.gallery).toEqual(before.gallery)
    expect(restore(storage.get('thetia-admin-products-v1')!)[getProducts().findIndex(x => x.slug === before.slug)].storyAr).toBe('قصة جديدة')
  })
  it('preserves unreadable local data instead of replacing it with seed on save', async () => {
    vi.resetModules()
    const raw = '{bad local catalog'
    const storage = new Map([['thetia-admin-products-v1', raw]])
    vi.stubGlobal('localStorage', { getItem: (key: string) => storage.get(key) ?? null, setItem: (key: string, value: string) => storage.set(key, value) })
    const module = await import('./catalogStore')
    const row = module.getProducts()[0]
    expect(module.saveProduct(row, row.slug)).toBe('migration')
    expect(storage.get('thetia-admin-products-v1')).toBe(raw)
  })
})
