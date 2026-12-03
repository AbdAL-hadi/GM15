import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium, expect } from '@playwright/test'

const base = process.env.SHAMS_QA_URL || 'http://127.0.0.1:5174'
const output = process.env.SHAMS_QA_OUTPUT || 'verification/screenshots/shams-video'
await mkdir(output, { recursive: true })
const browser = await chromium.launch({ channel: 'msedge', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const text = {
  ar: { photo: 'الصورة', video: 'الفيديو', play: 'تشغيل الفيديو', pause: 'إيقاف الفيديو مؤقتًا', replay: 'إعادة المشاهدة' },
  en: { photo: 'Photo', video: 'Video', play: 'Play video', pause: 'Pause video', replay: 'Watch again' },
}
const videoPath = '**/products/shams-showcase.mp4'

async function checkPlayback(lang, width, height) {
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: width === 390 })
  const errors = []
  let requests = 0
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => {
    // The product can have unrelated remote images and API calls in local catalog mode.
    if (message.type() === 'error' && message.location().url.includes('shams-showcase.mp4')) errors.push(message.text())
  })
  page.on('request', request => { if (request.url().endsWith('/shams-showcase.mp4')) requests++ })
  if (process.env.SHAMS_QA_PHOTO) {
    await page.route('**/2024/08/30-clear-1-500x500.png', route => route.fulfill({ path: process.env.SHAMS_QA_PHOTO }))
  }
  try {
    await page.goto(`${base}${lang === 'en' ? '/en' : ''}/p/shams`, { waitUntil: 'domcontentloaded' })
    const stage = page.locator('.t-pdp-stage')
    const tools = page.locator('.t-pdp-tools')
    const player = stage.locator('video')
    const photo = stage.locator('.t-pdp-photo')
    const button = key => (key === 'photo' || key === 'video' ? tools : stage).getByRole('button', { name: text[lang][key], exact: true })
    const time = () => player.evaluate(video => video.currentTime)
    const assertLayout = async () => {
      const next = await stage.boundingBox()
      expect(next.width).toBeCloseTo(original.width, 1)
      expect(next.height).toBeCloseTo(original.height, 1)
      expect((await tools.boundingBox()).height).toBeCloseTo(originalToolsHeight, 1)
      expect(await page.evaluate(() => globalThis.document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    }
    await expect(button('photo')).toHaveAttribute('aria-pressed', 'true')
    await expect(photo).toBeVisible()
    await expect(player).toBeHidden()
    await page.evaluate(async () => { await globalThis.document.fonts.ready })
    const original = await stage.boundingBox()
    const originalToolsHeight = (await tools.boundingBox()).height
    expect(await player.getAttribute('poster')).toBe(await photo.getAttribute('src'))
    expect(requests).toBe(0)

    if (width === 390) await button('video').tap()
    else {
      await button('video').focus()
      await page.keyboard.press('Enter')
    }
    await expect(button('video')).toHaveAttribute('aria-pressed', 'true')
    await expect(button('pause')).toBeVisible()
    await expect(player).toHaveCSS('object-fit', 'contain')
    await expect(player).toHaveJSProperty('videoWidth', 1080)
    await expect(player).toHaveJSProperty('loop', false)
    await expect(player).toHaveJSProperty('muted', true)
    await assertLayout()

    await expect.poll(time).toBeGreaterThan(.35)
    await button('pause').click()
    await expect(button('play')).toBeVisible()
    const pausedAt = await time()
    await button('play').click()
    await expect.poll(time).toBeGreaterThan(pausedAt + .2)
    await button('photo').click()
    await expect(player).toBeHidden()
    await expect(player).toHaveJSProperty('paused', true)
    const hiddenAt = await time()
    await expect(button('play')).toHaveCount(0)
    await assertLayout()
    expect(await time()).toBe(hiddenAt)
    await button('video').click()
    await expect.poll(time).toBeGreaterThan(hiddenAt + .2)
    await expect.poll(time, { timeout: 8000 }).toBeGreaterThan(3.8)
    await button('pause').click()
    await page.locator('.t-pdp-media').screenshot({ path: join(output, `shams-${lang}-${width}.png`) })
    await button('play').click()

    await expect(button('replay')).toBeVisible({ timeout: 14000 })
    await expect(player).toBeVisible()
    await expect(player).toHaveJSProperty('ended', true)
    expect(await time()).toBeCloseTo(10, 1)
    await assertLayout()
    await button('replay').click()
    await expect(button('pause')).toBeVisible()
    expect(await time()).toBeLessThan(2)
    await button('photo').click()
    await button('video').click()
    await expect(button('replay')).toBeVisible({ timeout: 14000 })
    await button('photo').click()
    await button('video').click()
    await expect(button('pause')).toBeVisible()
    expect(await time()).toBeLessThan(2)
    expect(errors).toEqual([])
    console.log(`PASS ${lang} ${width}×${height}: photo, lazy load, pause, resume, natural end, replay, stable frame`)
  } finally {
    await page.close()
  }
}

try {
  for (const lang of ['ar', 'en']) {
    await Promise.all([checkPlayback(lang, 1440, 900), checkPlayback(lang, 390, 844)])
  }
  const page = await browser.newPage()
  await page.route(videoPath, route => route.abort())
  await page.goto(`${base}/en/p/shams`, { waitUntil: 'domcontentloaded' })
  const tools = page.locator('.t-pdp-tools')
  await tools.getByRole('button', { name: 'Video', exact: true }).click()
  await expect(page.getByRole('alert').filter({ hasText: 'The video could not load.' })).toBeVisible()
  await tools.getByRole('button', { name: 'Photo', exact: true }).click()
  await expect(page.locator('.t-pdp-photo')).toBeVisible()
  await tools.getByRole('button', { name: '360° view' }).click()
  await expect(page.locator('.t-pdp-stage canvas')).toBeVisible()
  await tools.getByRole('button', { name: 'Open the lid' }).click()
  await expect(tools.getByRole('button', { name: 'Close the lid' })).toHaveAttribute('aria-pressed', 'true')
  await tools.getByRole('button', { name: 'Spray', exact: true }).click()
  await tools.getByRole('button', { name: 'Spin', exact: true }).click()
  await expect(tools.getByRole('button', { name: 'Stop spinning' })).toHaveAttribute('aria-pressed', 'true')
  await page.goto(`${base}/en/p/jawa`, { waitUntil: 'domcontentloaded' })
  await expect(page.locator('.t-pdp-photo')).toBeVisible()
  await expect(tools.getByRole('button', { name: 'Video', exact: true })).toHaveCount(0)
  console.log('PASS failed video fallback, 360° controls, and Shams-only scope')
} finally {
  await browser.close()
}
