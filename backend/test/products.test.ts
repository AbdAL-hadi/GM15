import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { AddressInfo } from 'node:net'
import { MongoMemoryServer } from 'mongodb-memory-server'
import { createConnection } from 'mongoose'
import { createApp } from '../src/bootstrap'
import { parseEnv } from '../src/config/env'
import { createAdminAccount } from '../src/auth/create-admin-account'
import { productModel } from '../src/products/product.schema'

const frontendOrigin = 'http://127.0.0.1:5173'
const secret = 'product-integration-test-secret-with-32-characters'

async function json(response: Response): Promise<Record<string, unknown>> { return await response.json() as Record<string, unknown> }
function cookie(response: Response): string { return (response.headers.get('set-cookie') || '').split(';')[0] || '' }

test('product REST API uses isolated MongoDB, admin session and atomic revisions', async () => {
  const mongo = await MongoMemoryServer.create({ instance: { dbName: 'thetia_products_test' } })
  const uri = mongo.getUri('thetia_products_test')
  const connection = await createConnection(uri, { autoIndex: false }).asPromise()
  let app: Awaited<ReturnType<typeof createApp>> | undefined
  try {
    await productModel(connection).createIndexes()
    await createAdminAccount(connection, { name: 'Product Admin', email: 'products@example.com', password: 'correct-password-at-least-12' })
    app = await createApp(parseEnv({ NODE_ENV: 'test', MONGODB_URI: uri, SESSION_SECRET: secret, FRONTEND_ORIGIN: frontendOrigin }))
    await app.listen(0, '127.0.0.1')
    const base = `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}/api/v1`
    for (let i = 0; i < 30; i++) {
      if ((await fetch(`${base}/ready`)).status === 200) break
      await new Promise(resolve => setTimeout(resolve, 100))
    }
    const call = (path: string, method = 'GET', body?: unknown, credentials?: { cookie: string; token: string }) => fetch(base + path, {
      method,
      headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(credentials ? { Cookie: credentials.cookie, 'X-CSRF-Token': credentials.token, Origin: frontendOrigin } : {}) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    })
    assert.equal((await call('/admin/products')).status, 401)
    assert.equal((await call('/products')).status, 200)
    const csrf = await call('/auth/csrf')
    const pre = { token: (await json(csrf)).csrfToken as string, cookie: cookie(csrf) }
    const login = await call('/auth/login', 'POST', { email: 'products@example.com', password: 'correct-password-at-least-12' }, pre)
    assert.equal(login.status, 201)
    const auth = { token: (await json(login)).csrfToken as string, cookie: cookie(login) }
    assert.equal((await call('/admin/products', 'POST', { nameAr: 'ورد' })).status, 403)
    const draftBody = {
      id: 'ward', slug: 'ward', kind: 'perfume', nameAr: 'ورد', nameEn: 'WARD',
      descriptionAr: 'وصف ورد', descriptionEn: 'Rose description',
      options: [{ id: 'ward-50', sku: 'WARD-50', type: 'size', label: '50ml', priceMinor: 15925, compareAtMinor: 17950, enabled: true, default: true, demo: true }],
      scentNotes: [{ id: 'rose', ar: 'ورد', en: 'Rose', stage: 'heart' }],
      recommendation: { families: ['floral'], for: [], strength: null, time: [] },
    }
    const create = await call('/admin/products', 'POST', draftBody, auth)
    assert.equal(create.status, 201, JSON.stringify(await json(create.clone())))
    const created = await json(create)
    assert.equal(created.status, 'draft')
    assert.equal(created.revision, 1)
    assert.equal((created.options as { priceMinor: number }[])[0]?.priceMinor, 15925)
    assert.equal((await call('/products/ward')).status, 404)
    assert.equal((await call('/admin/products', 'POST', draftBody, auth)).status, 409)
    assert.equal((await call('/admin/products', 'POST', { ...draftBody, id: 'ward-2', slug: 'ward-2', options: [{ ...draftBody.options[0], id: 'ward-2-50', sku: 'WARD2-50' }] }, auth)).status, 201)
    assert.equal((await call('/admin/products/ward/publish', 'POST', { revision: 1 }, auth)).status, 400)
    assert.equal((await call('/admin/products/ward', 'PATCH', { revision: 1, slug: 'changed' }, auth)).status, 400)
    assert.equal((await call('/admin/products/ward', 'PATCH', { revision: 1, nameAr: { $ne: null } }, auth)).status, 400)
    assert.equal((await call('/admin/products/ward', 'PATCH', { revision: 1, options: [{ ...draftBody.options[0], priceMinor: { $gt: 0 } }] }, auth)).status, 400)
    assert.equal((await call('/admin/products/ward', 'PATCH', { revision: 1, options: [{ ...draftBody.options[0], compareAtMinor: 100 }] }, auth)).status, 400)
    assert.equal((await call('/admin/products/ward', 'PATCH', { revision: 1, options: [draftBody.options[0], { ...draftBody.options[0], id: 'other' }] }, auth)).status, 400)
    const updatedResponse = await call('/admin/products/ward', 'PATCH', { revision: 1, taglineAr: 'عبارة جديدة', gallery: [{ id: 'ward-photo', url: '/assets/ward.jpg', altAr: 'زجاجة ورد', altEn: 'Ward bottle', primary: true }] }, auth)
    assert.equal(updatedResponse.status, 200, JSON.stringify(await json(updatedResponse.clone())))
    const updated = await json(updatedResponse)
    assert.equal(updated.revision, 2)
    assert.equal(updated.descriptionEn, draftBody.descriptionEn)
    assert.equal((updated.options as { priceMinor: number }[])[0]?.priceMinor, 15925)
    assert.equal(updated.taglineAr, 'عبارة جديدة')
    assert.equal((await call('/admin/products/ward', 'PATCH', { revision: 1, nameAr: 'نسخة قديمة' }, auth)).status, 409)
    const publish = await call('/admin/products/ward/publish', 'POST', { revision: 2 }, auth)
    assert.equal(publish.status, 201, JSON.stringify(await json(publish.clone())))
    const published = await json(publish)
    assert.equal(published.revision, 3)
    const publicOne = await call('/products/ward')
    assert.equal(publicOne.status, 200)
    const publicText = JSON.stringify(await json(publicOne))
    for (const hidden of ['_id', 'revision', 'status', 'createdAt', 'updatedAt']) assert.ok(!publicText.includes(`"${hidden}"`))
    assert.equal((await call('/admin/products/ward', 'PATCH', { revision: 3, options: [{ ...draftBody.options[0], enabled: false, default: false }] }, auth)).status, 400)
    const list = await json(await call('/products?search=WARD&kind=perfume&page=1&limit=1'))
    assert.equal(list.total, 1)
    assert.equal((list.items as unknown[]).length, 1)
    assert.equal((await call('/products?status=draft')).status, 400)
    assert.equal((await call('/admin/products?search=WARD2-50&status=draft&page=1&limit=1', 'GET', undefined, auth)).status, 200)
    const adminList = await json(await call('/admin/products?search=WARD2-50&status=draft&page=1&limit=1', 'GET', undefined, auth))
    assert.equal(adminList.total, 1)
    const archived = await call('/admin/products/ward/archive', 'POST', { revision: 3 }, auth)
    assert.equal(archived.status, 201)
    assert.equal((await call('/products/ward')).status, 404)
    const restored = await call('/admin/products/ward/restore', 'POST', { revision: 4 }, auth)
    assert.equal(restored.status, 201)
    assert.equal((await json(restored)).status, 'draft')
    assert.equal((await call('/products/ward')).status, 404)
    assert.equal((await call('/admin/products/ward', 'PATCH', { revision: 5, gallery: [{ id: 'bad-photo', url: 'blob:https://example.com/x', altAr: 'x', altEn: 'x', primary: true }] }, auth)).status, 400)
    const cleared = await call('/admin/products/ward', 'PATCH', { revision: 5, taglineAr: null }, auth)
    assert.equal(cleared.status, 200)
    assert.equal((await json(cleared)).taglineAr, null)
    assert.equal((await call('/admin/products', 'POST', { ...draftBody, slug: 'bad', _id: 'hijack' }, auth)).status, 400)
    const imported = { ...draftBody, id: 'imported', slug: 'imported', status: 'published', options: [{ ...draftBody.options[0], id: 'imported-50', sku: 'IMPORTED-50' }], gallery: [{ id: 'imported-photo', url: 'https://example.com/product.jpg', altAr: 'عبوة', altEn: 'Bottle', primary: true }] }
    assert.equal((await call('/admin/products/import', 'POST', imported, auth)).status, 201)
    assert.equal((await call('/products/imported')).status, 200)
    assert.equal((await call('/admin/products/import', 'POST', imported, auth)).status, 409)
    assert.equal((await call('/admin/products/import', 'POST', { ...imported, id: 'other-import', slug: 'other-import', options: [{ ...imported.options[0], id: 'other-option' }] }, auth)).status, 409)
    assert.equal((await call('/admin/products/import', 'POST', { ...imported, id: 'bad-import', slug: 'bad-import', _id: 'operator' }, auth)).status, 400)
    const blankSku = { ...imported, id: 'legacy-blank', slug: 'legacy-blank', status: 'draft', options: [{ ...imported.options[0], id: 'legacy-option', sku: '' }] }
    assert.equal((await call('/admin/products/import', 'POST', blankSku, auth)).status, 201)
    await productModel(connection).collection.updateOne({ id: 'legacy-blank' }, { $set: { skuKeys: [] } })
    for (let n = 1; n <= 3; n++) {
      const body = { ...blankSku, id: `blank-${n}`, slug: `blank-${n}`, options: [{ ...blankSku.options[0], id: `blank-option-${n}` }] }
      const response = await call('/admin/products/import', 'POST', body, auth)
      assert.equal(response.status, 201, JSON.stringify(await json(response.clone())))
      assert.equal((await call('/admin/products/import', 'POST', body, auth)).status, 409)
      const raw = await productModel(connection).collection.findOne({ id: body.id })
      assert.equal(Object.hasOwn(raw!, 'skuKeys'), false)
    }
    assert.equal(await productModel(connection).countDocuments({ id: /^blank-/ }), 3)
    await connection.db!.collection('admin_users').updateOne({ emailNormalized: 'products@example.com' }, { $set: { role: 'viewer' } })
    assert.equal((await call('/admin/products', 'GET', undefined, auth)).status, 403)
  } finally {
    if (app) await app.close()
    await connection.close()
    await mongo.stop()
  }
})
