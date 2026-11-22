import { createRequire } from 'node:module'
import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { mkdir, readFile } from 'node:fs/promises'
import { chromium, expect } from '@playwright/test'
import { unzipSync, strFromU8 } from 'fflate'

const backendRequire = createRequire(new URL('../backend/package.json', import.meta.url))
const { MongoMemoryServer } = backendRequire('mongodb-memory-server')
const mongoose = backendRequire('mongoose')
const { createApp } = backendRequire('./dist/bootstrap.js')
const { parseEnv } = backendRequire('./dist/config/env.js')
const { createAdminAccount } = backendRequire('./dist/auth/create-admin-account.js')
const { productModel } = backendRequire('./dist/products/product.schema.js')
const frontend = 'http://localhost:5197'
const screenshotDir = new URL('../verification/screenshots/', import.meta.url)
let mongo, connection, app, vite, browser

async function waitFor(url) {
  for (let i = 0; i < 80; i++) {
    try { if ((await fetch(url)).ok) return } catch { /* wait for startup */ }
    await new Promise(resolve => setTimeout(resolve, 150))
  }
  throw new Error('Local test server did not start')
}
async function login(page, email, password) {
  await page.goto(`${frontend}/en/admin/products`, { waitUntil: 'domcontentloaded' })
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('heading', { name: 'Products' }).last()).toBeVisible()
}
const screenshot = (page, name) => page.screenshot({ path: fileURLToPath(new URL(name, screenshotDir)), fullPage: true })
const overflow = page => page.evaluate(() => globalThis.document.documentElement.scrollWidth > globalThis.window.innerWidth)
const navigate = (page, path) => page.goto(`${frontend}${path}`, { waitUntil: 'domcontentloaded' })

try {
  mongo = await MongoMemoryServer.create({ instance: { dbName: 'thetia_catalog_browser_test' } })
  const uri = mongo.getUri('thetia_catalog_browser_test')
  connection = await mongoose.createConnection(uri, { autoIndex: false }).asPromise()
  await productModel(connection).createIndexes()
  const email = `catalog-${randomBytes(8).toString('hex')}@example.com`
  const password = randomBytes(24).toString('base64url')
  await createAdminAccount(connection, { name: 'Catalog QA', email, password })
  app = await createApp(parseEnv({ NODE_ENV: 'test', MONGODB_URI: uri, SESSION_SECRET: randomBytes(48).toString('base64url'), FRONTEND_ORIGIN: frontend }))
  await app.listen(0, '127.0.0.1')
  const apiPort = app.getHttpServer().address().port
  await waitFor(`http://127.0.0.1:${apiPort}/api/v1/ready`)
  vite = spawn(process.execPath, [fileURLToPath(new URL('../node_modules/vite/bin/vite.js', import.meta.url)), '--host', '127.0.0.1', '--port', '5197', '--strictPort'], {
    cwd: fileURLToPath(new URL('../', import.meta.url)),
    env: { ...process.env, VITE_CATALOG_SOURCE: 'api', VITE_ADMIN_API_URL: `http://localhost:${apiPort}` },
    stdio: 'ignore', windowsHide: true,
  })
  await waitFor(frontend)
  browser = await chromium.launch({ channel: 'msedge', headless: true })
  const desktop = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true })
  const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true })
  const first = await desktop.newPage(); const second = await mobile.newPage()
  const errors = []
  first.on('pageerror', error => errors.push(error.message)); second.on('pageerror', error => errors.push(error.message))
  await mkdir(screenshotDir, { recursive: true })
  await login(first, email, password)
  await expect(first.getByText('No products have been saved on the server yet.')).toBeVisible()
  await screenshot(first, 'catalog-api-admin-empty-1440.png')
  await first.evaluate(async () => {
    const photoId = 'qa-local-photo'
    const draft = { slug: 'qa-local-draft', name: 'مسودة صورة محلية', nameEn: 'Local image draft', kind: 'perfume', description: 'تجربة', descriptionEn: 'Test', taglineAr: '', taglineEn: '', storyAr: '', storyEn: '', scentNotes: [], status: 'draft', updatedAt: null, data: null, variants: [], gallery: [{ id: photoId, source: 'local', altAr: 'صورة', altEn: 'Photo', primary: true }] }
    localStorage.setItem('thetia-admin-products-v1', JSON.stringify({ version: 3, products: [draft] }))
    await new Promise((resolve, reject) => {
      const open = globalThis.indexedDB.open('thetia-product-images-v1', 1)
      open.onupgradeneeded = () => open.result.createObjectStore('images')
      open.onerror = () => reject(open.error)
      open.onsuccess = () => { const db = open.result; const tx = db.transaction('images', 'readwrite'); tx.objectStore('images').put(new Blob(['qa-image-bytes'], { type: 'image/png' }), photoId); tx.oncomplete = () => { db.close(); resolve() }; tx.onerror = () => reject(tx.error) }
    })
  })
  await first.locator('.admin-transfer summary').click()
  const downloadPromise = first.waitForEvent('download')
  await first.getByRole('button', { name: 'Download complete backup' }).click()
  const download = await downloadPromise
  const archive = unzipSync(await readFile(await download.path()))
  if (!archive['images/qa-local-photo.png'] || !strFromU8(archive['catalog.json']).includes('qa-local-draft')) throw new Error('Backup omitted local catalog/image')
  await first.getByRole('button', { name: 'Preview transfer' }).click()
  await expect(first.getByText(/Local IndexedDB image needs/)).toBeVisible()
  await screenshot(first, 'catalog-api-transfer-1440.png')
  await expect(first.getByText('No products have been saved on the server yet.')).toBeVisible()
  await login(second, email, password)
  const slug = `qa-ward-${randomBytes(4).toString('hex')}`
  await first.getByRole('link', { name: 'Add product' }).click()
  await first.getByLabel('Arabic name').first().fill('ورد تجريبي')
  await first.getByLabel('English name').first().fill('QA Ward')
  await first.getByLabel('Slug').fill(slug)
  await first.getByRole('textbox', { name: 'Product description' }).fill('QA floral fragrance')
  await first.getByRole('tab', { name: /العربية/ }).click()
  await first.getByRole('textbox', { name: 'وصف المنتج' }).fill('عطر تجريبي للاختبار')
  await first.getByRole('button', { name: 'Save product' }).click()
  await expect(first.getByText('Product saved on the server.')).toBeVisible()
  await expect(first).toHaveURL(new RegExp(`${slug}/edit$`))
  await second.reload()
  await second.getByRole('searchbox').fill(slug)
  await expect(second.getByText('1 results')).toBeVisible()
  await expect(second.locator('.admin-status')).toContainText('Draft')
  await screenshot(second, 'catalog-api-admin-390.png')
  await first.getByRole('button', { name: 'Add option' }).click()
  await first.getByLabel('SKU').fill(`QA-${slug}`)
  await first.getByLabel('Label').fill('50 mL')
  await first.getByLabel('Price (₪)').fill('159.25')
  await first.getByLabel('Permanent image URL').fill('/products/ward.jpg')
  await first.getByRole('button', { name: 'Add image' }).click()
  await first.locator('.admin-form-grid select').last().selectOption('published')
  await first.getByRole('button', { name: 'Save product' }).click()
  await expect(first.getByText('Product saved on the server.')).toBeVisible()
  await navigate(second, '/en/shop')
  await expect(second.getByText('QA Ward').first()).toBeVisible()
  await screenshot(second, 'catalog-api-shop-390.png')
  await navigate(second, `/en/p/${slug}`)
  await expect(second.getByRole('heading', { name: 'QA Ward' })).toBeVisible()
  await expect(second.locator('.t-pdp-price')).toContainText('159.25')
  await second.getByRole('button', { name: 'Add to bag' }).click()
  await expect(second.getByRole('dialog', { name: /bag/i }).getByText('QA Ward')).toBeVisible()
  await navigate(second, '/en/shop')
  const storeDesktop = await desktop.newPage(); await navigate(storeDesktop, '/en/shop')
  await expect(storeDesktop.getByText('QA Ward').first()).toBeVisible()
  await screenshot(storeDesktop, 'catalog-api-shop-1440.png')
  await navigate(first, '/en/admin/products')
  await first.getByRole('searchbox').fill(slug)
  await expect(first.getByText('1 results')).toBeVisible()
  await screenshot(first, 'catalog-api-admin-1440.png')
  await first.getByRole('button', { name: 'Archive' }).click()
  await first.getByRole('dialog').getByRole('button', { name: 'Archive' }).click()
  await expect(first.getByText('Product status updated.')).toBeVisible()
  await second.reload()
  await expect(second.getByText('QA Ward')).toHaveCount(0)
  await first.getByRole('button', { name: 'Restore' }).click()
  await first.getByRole('dialog').getByRole('button', { name: 'Restore as draft' }).click()
  await expect(first.locator('.admin-status')).toContainText('Draft')
  await navigate(first, `/en/admin/products/${slug}/edit`)
  await expect(first.getByRole('heading', { name: 'Edit product' })).toBeVisible()
  await navigate(second, `/en/admin/products/${slug}/edit`)
  await expect(second.getByRole('heading', { name: 'Edit product' })).toBeVisible()
  await first.getByLabel('English name').first().fill('QA Ward First')
  await second.getByLabel('English name').first().fill('QA Ward Second')
  await first.getByRole('button', { name: 'Save product' }).click()
  await expect(first.getByText('Product saved on the server.')).toBeVisible()
  await second.getByRole('button', { name: 'Save product' }).click()
  await expect(second.getByText(/A newer server version exists/)).toBeVisible()
  if (await second.getByLabel('English name').first().inputValue() !== 'QA Ward Second') throw new Error('409 conflict discarded unsaved edits')
  const importSlug = `qa-import-${randomBytes(4).toString('hex')}`
  await navigate(first, '/en/admin/products')
  await first.evaluate(localSlug => {
    const draft = { slug: localSlug, name: 'عطر محلي تجريبي', nameEn: 'Local import draft', kind: 'perfume', description: 'وصف تجريبي', descriptionEn: 'Demo description', taglineAr: '', taglineEn: '', storyAr: '', storyEn: '', scentNotes: [], status: 'draft', updatedAt: null, data: null, variants: [], gallery: [] }
    localStorage.setItem('thetia-admin-products-v1', JSON.stringify({ version: 3, products: [draft] }))
  }, importSlug)
  await first.locator('.admin-transfer summary').click()
  const importBackup = first.waitForEvent('download')
  await first.getByRole('button', { name: 'Download complete backup' }).click()
  await importBackup
  await first.getByRole('button', { name: 'Preview transfer' }).click()
  await expect(first.getByText('Source: saved. Create 1; skip 0; pending 0.')).toBeVisible()
  await first.getByRole('button', { name: 'Import planned products' }).click()
  await expect(first.getByText('unchanged: Imported successfully')).toBeVisible()
  await navigate(second, '/en/admin/products')
  await second.getByRole('searchbox').fill(importSlug)
  await expect(second.getByText('1 results')).toBeVisible()
  await first.getByRole('button', { name: 'Preview transfer' }).click()
  await expect(first.getByText('Source: saved. Create 0; skip 1; pending 0.')).toBeVisible()
  if (await overflow(first) || await overflow(second) || await overflow(storeDesktop)) throw new Error('Horizontal overflow')
  if (errors.length) throw new Error(errors.join('\n'))
  console.log('CATALOG_BROWSER_OK: two contexts, draft sharing, publish, shop, archive, revision 409, backup/import idempotency, 1440/390')
} finally {
  await browser?.close()
  vite?.kill()
  await app?.close()
  await connection?.close()
  await mongo?.stop()
}
