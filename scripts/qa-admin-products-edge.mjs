import { chromium } from '@playwright/test'

const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true })
const base = 'http://127.0.0.1:4191'
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
await page.goto(`${base}/en/admin/products`)
await page.locator('.admin-product-cell').first().waitFor()
await page.locator('.admin-filters select').first().selectOption('oil')
if (await page.locator('.admin-product-cell').count() === 0) throw new Error('Oil filter returned no results')
await page.locator('.admin-filters select').first().selectOption('all')
await page.locator('.admin-filters select').nth(1).selectOption('draft')
await page.getByText('No products match these filters.').waitFor()
await page.getByRole('button', { name: 'Reset filters' }).click()
await page.locator('.admin-filters select').last().selectOption('modified')
await page.getByRole('button', { name: 'Next' }).click()
await page.getByText('2 / 4').waitFor()
await page.getByRole('button', { name: 'Previous' }).click()
await page.getByText('1 / 4').waitFor()
await page.goto(`${base}/en/p/cloud`)
await page.getByRole('button', { name: /Add to wishlist/ }).first().click()
await page.getByRole('button', { name: 'Add to bag' }).click()
const saved = await page.evaluate(() => ({ bag: globalThis.localStorage.getItem('thetia-bag'), wish: globalThis.localStorage.getItem('thetia-wish') }))
if (!saved.bag?.includes('cloud') || !saved.wish?.includes('cloud')) throw new Error('Bag or wishlist stopped saving')
await page.close()

const empty = await browser.newContext()
await empty.addInitScript(() => globalThis.localStorage.setItem('thetia-admin-products-v1', JSON.stringify({ version: 1, products: [] })))
const blank = await empty.newPage()
const errors = []
blank.on('pageerror', error => errors.push(error.message))
for (const path of ['/en', '/en/shop', '/en/notes', '/en/refill']) {
  await blank.goto(`${base}${path}`)
  await blank.locator('.t-site').waitFor()
  if (errors.length) throw new Error(`Empty catalog crashed at ${path}: ${errors.join('; ')}`)
}
await empty.close()
await browser.close()
console.log('Filters, sorting, pagination, and empty catalog passed')
