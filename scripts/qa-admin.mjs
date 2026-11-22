import { chromium } from '@playwright/test'
import { mkdir } from 'node:fs/promises'

const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true })
const root = 'http://127.0.0.1:4190'
await mkdir('verification/screenshots', { recursive: true })
const results = []
for (const width of [1440, 390]) {
  const page = await browser.newPage({ viewport: { width, height: width === 390 ? 844 : 900 } })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  for (const prefix of ['/admin', '/en/admin']) {
    for (const path of ['', '/products', '/inventory', '/orders', '/reports', '/experience', '/content', '/team', '/unknown']) {
      await page.goto(`${root}${prefix}${path}`)
      await page.locator('#admin-main h2').waitFor()
      await page.reload()
      await page.locator('#admin-main h2').waitFor()
      const state = await page.evaluate(() => ({
        heading: globalThis.document.querySelector('#admin-main h2')?.textContent,
        active: globalThis.document.querySelectorAll('.admin-sidebar .admin-nav-link.active').length,
        overflow: globalThis.document.documentElement.scrollWidth > globalThis.innerWidth,
        dir: globalThis.document.documentElement.dir,
        storeHeader: !!globalThis.document.querySelector('.t-header'),
      }))
      if (state.overflow || state.storeHeader || (path !== '/unknown' && state.active !== 1)) throw new Error(`${prefix}${path}: ${JSON.stringify(state)}`)
      results.push({ width, route: `${prefix}${path}`, ...state })
    }
  }
  await page.goto(`${root}/admin`)
  await page.locator('#admin-main h2').waitFor()
  if (width === 1440) await page.screenshot({ path: 'verification/screenshots/admin-overview-1440.png' })
  if (width === 390) {
    const opener = page.getByRole('button', { name: 'فتح قائمة الإدارة' })
    await opener.click()
    await page.locator('.admin-dialog').screenshot({ path: 'verification/screenshots/admin-drawer-390.png' })
    await page.keyboard.press('Escape')
    await page.waitForFunction(() => !globalThis.document.querySelector('.admin-dialog')?.open)
    if (!(await opener.evaluate(el => el === globalThis.document.activeElement))) throw new Error('Drawer focus was not restored')
    await opener.click()
    await page.mouse.click(360, 130)
    await page.waitForFunction(() => !globalThis.document.querySelector('.admin-dialog')?.open)
    await opener.click()
    await page.getByRole('dialog').getByRole('link', { name: 'المنتجات' }).click()
    await page.waitForURL('**/admin/products')
    if (await page.locator('.admin-dialog').evaluate(el => el.open)) throw new Error('Drawer remained open after navigation')
  }
  await page.goto(`${root}/admin/experience`)
  await page.getByRole('link', { name: 'English' }).click()
  await page.waitForURL('**/en/admin/experience')
  await page.getByRole('link', { name: 'العربية' }).click()
  await page.waitForURL('**/admin/experience')
  for (const storePath of ['/', '/shop', '/choose']) {
    await page.goto(`${root}${storePath}`)
    await page.locator('.t-header').waitFor()
    if (await page.locator('.admin-sidebar').count()) throw new Error(`Admin navigation leaked into ${storePath}`)
  }
  if (errors.length) throw new Error(errors.join('\n'))
  await page.close()
}
await browser.close()
console.log(`Checked ${results.length} admin route views, reload, language switch, mobile drawer, focus, and overflow.`)
