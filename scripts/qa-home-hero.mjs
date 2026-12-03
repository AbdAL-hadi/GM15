import { chromium, expect } from '@playwright/test'
import { mkdir } from 'node:fs/promises'

const base = process.env.HERO_QA_URL || 'http://127.0.0.1:5174'
const output = process.env.HERO_QA_OUTPUT || 'verification/screenshots/home-wide'
await mkdir(output, { recursive: true })

const browser = await chromium.launch({ channel: 'msedge' })
try {
  await Promise.all([[1366, 768, '/'], [1440, 900, '/en'], [1920, 1080, '/'], [390, 844, '/en']].map(async ([width, height, path]) => {
    const page = await browser.newPage({ viewport: { width, height } })
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    page.on('console', message => {
      const url = message.location().url
      if (message.type() === 'error' && (!url || url.startsWith(base))) errors.push(message.text())
    })
    await page.goto(base + path, { waitUntil: 'domcontentloaded' })
    const hero = page.locator('.t-brand-video')
    const video = hero.locator('video')
    const banner = hero.locator('.t-brand-video-banner')
    const controls = hero.locator('.t-brand-video-controls')
    const playback = controls.getByRole('button').first()
    const sound = controls.getByRole('button').last()
    const modeSwitch = hero.locator('.t-brand-media-switch')
    const videoChoice = modeSwitch.getByRole('button', { name: path === '/' ? 'الفيديو' : 'Video' })
    const imageChoice = modeSwitch.getByRole('button', { name: path === '/' ? 'الصورة' : 'Image' })
    const state = () => video.evaluate(player => ({
      time: player.currentTime, duration: player.duration, ended: player.ended,
      paused: player.paused, muted: player.muted, loop: player.loop, inline: player.playsInline,
    }))
    const frame = () => video.evaluate(player => {
      const canvas = globalThis.document.createElement('canvas')
      canvas.width = 48
      canvas.height = 27
      const context = canvas.getContext('2d')
      context.drawImage(player, 0, 0, 48, 27)
      return canvas.toDataURL()
    })
    await expect.poll(async () => (await state()).time).toBeGreaterThan(0.15)
    expect(await state()).toMatchObject({ muted: true, loop: false, inline: true })
    await expect.poll(() => banner.evaluate(image => image.naturalWidth)).toBe(1774)
    await expect(banner).toHaveCSS('opacity', '0')
    const initialBox = await hero.boundingBox()
    const header = page.locator('.t-header')
    const headerBox = await header.boundingBox()
    const olives = header.locator('.t-header-olives img')
    expect(initialBox.x).toBe(0)
    expect(initialBox.width).toBe(width)
    expect(initialBox.y).toBeCloseTo(headerBox.height, 0)
    if (width > 760) expect(initialBox.y + initialBox.height).toBeCloseTo(height, 0)
    else expect(initialBox.height).toBeCloseTo(width / 2, 0)
    await expect(header).toHaveCSS('position', 'sticky')
    await expect(olives).toHaveCount(2)
    for (const olive of await olives.all()) await expect.poll(() => olive.evaluate(image => image.naturalWidth)).toBe(1774)
    const switchBox = await modeSwitch.boundingBox()
    const controlsBox = await controls.boundingBox()
    expect(switchBox.x + switchBox.width).toBeLessThan(controlsBox.x)
    await expect(videoChoice).toHaveAttribute('aria-pressed', 'true')
    await expect(imageChoice).toHaveAttribute('aria-pressed', 'false')
    await page.screenshot({ path: output + '/' + width + '-video.png' })
    await expect(playback).toHaveAccessibleName(path === '/' ? 'إيقاف الفيديو مؤقتًا' : 'Pause video')
    await playback.focus()
    await page.keyboard.press('Enter')
    await expect.poll(async () => (await state()).paused).toBe(true)
    const pausedAt = (await state()).time
    await sound.click()
    await expect.poll(async () => (await state()).muted).toBe(false)
    expect((await state()).time).toBe(pausedAt)
    await playback.click()
    await expect.poll(async () => (await state()).time).toBeGreaterThan(pausedAt)
    for (let attempt = 0; attempt < 2; attempt++) {
      await imageChoice.focus()
      await page.keyboard.press('Enter')
      await expect(imageChoice).toHaveAttribute('aria-pressed', 'true')
      await expect(controls).toHaveCount(0)
      await expect.poll(async () => (await state()).paused).toBe(true)
      const savedTime = (await state()).time
      await expect(banner).toHaveCSS('opacity', '1')
      expect(await state()).toMatchObject({ time: savedTime, paused: true, ended: false, muted: false })
      await videoChoice.click()
      await expect(videoChoice).toHaveAttribute('aria-pressed', 'true')
      await expect(banner).toHaveCSS('opacity', '0')
      await expect.poll(async () => (await state()).time).toBeGreaterThan(savedTime)
      expect(await state()).toMatchObject({ paused: false, ended: false, muted: false })
      expect(await hero.boundingBox()).toEqual(initialBox)
    }
    await sound.click()
    await expect.poll(async () => (await state()).muted).toBe(true)
    const originalVideo = await video.elementHandle()
    const firstFrame = await frame()
    await expect.poll(async () => (await state()).ended, { timeout: 15000 }).toBe(true)
    expect((await state()).time).toBe((await state()).duration)
    await expect(imageChoice).toHaveAttribute('aria-pressed', 'true')
    const lastFrame = await frame()
    expect(lastFrame).not.toBe(firstFrame)
    await expect(controls).toHaveCount(0)
    await expect(banner).toHaveCSS('opacity', '1')
    await expect(banner).toHaveCSS('object-fit', width > 760 ? 'cover' : 'contain')
    await expect(banner).toHaveCSS('transition-duration', '0.5s')
    await expect(banner).toHaveAttribute('aria-hidden', 'false')
    expect(await hero.boundingBox()).toEqual(initialBox)
    expect(await modeSwitch.boundingBox()).toEqual(switchBox)
    expect(await state()).toMatchObject({ ended: true, paused: true, time: (await state()).duration })
    expect(await frame()).toBe(lastFrame)
    expect(await video.evaluate((current, original) => current === original, originalVideo)).toBe(true)
    expect(await video.getAttribute('poster')).toBeNull()
    const dimensions = await video.evaluate(player => {
      const { width, height } = player.getBoundingClientRect()
      return { ratio: width / height, naturalRatio: player.videoWidth / player.videoHeight, overflow: globalThis.document.documentElement.scrollWidth > globalThis.innerWidth }
    })
    expect(dimensions.naturalRatio).toBeCloseTo(16 / 9, 2)
    expect(dimensions.overflow).toBe(false)
    await page.screenshot({ path: output + '/' + width + '-ended.png' })
    await videoChoice.click()
    await expect.poll(async () => (await state()).paused).toBe(false)
    await expect(banner).toHaveCSS('opacity', '0')
    await expect(controls.getByRole('button')).toHaveCount(2)
    expect((await state()).muted).toBe(true)
    expect((await state()).time).toBeLessThan(2)
    await expect.poll(async () => (await state()).ended, { timeout: 15000 }).toBe(true)
    await expect(banner).toHaveCSS('opacity', '1')
    expect(await hero.boundingBox()).toEqual(initialBox)
    const oliveBox = await olives.first().boundingBox()
    await page.evaluate(() => globalThis.scrollTo(0, globalThis.innerHeight + 100))
    await expect.poll(() => page.evaluate(() => globalThis.scrollY)).toBeGreaterThan(0)
    expect(await header.boundingBox()).toEqual(headerBox)
    expect(await olives.first().boundingBox()).toEqual(oliveBox)
    await page.screenshot({ path: output + '/' + width + '-sticky.png' })
    await header.locator('button.t-bag').click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await page.getByRole('dialog').getByRole('button').first().click()
    if (width === 390) {
      const menu = header.locator('.t-burger')
      await menu.click()
      await expect(menu).toHaveAttribute('aria-expanded', 'true')
      await expect(header.locator('nav')).toBeVisible()
      await header.locator('.t-lang-mobile').click()
      await expect(page).toHaveURL(base + '/')
      await expect(menu).toHaveAttribute('aria-expanded', 'false')
      await menu.click()
    }
    await header.locator('nav a[href$="/shop"]').click()
    await expect(page).toHaveURL(base + (path === '/en' && width !== 390 ? '/en/shop' : '/shop'))
    await expect(olives).toHaveCount(0)
    expect(errors).toEqual([])
    await page.close()
    console.log(width + ': full-width hero, sticky olives, navigation, manual switching and replay passed')
  }))

  for (const reducedMotion of ['reduce', 'no-preference']) {
    const page = await browser.newPage({ reducedMotion })
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    if (reducedMotion === 'no-preference') {
      await page.addInitScript(() => {
        const nativePlay = globalThis.HTMLMediaElement.prototype.play
        let blocked = false
        globalThis.HTMLMediaElement.prototype.play = function () {
          if (!blocked && this.closest('.t-brand-video')) {
            blocked = true
            return Promise.reject(new Error('Autoplay blocked for test'))
          }
          return nativePlay.call(this)
        }
      })
    }
    await page.goto(base + '/en', { waitUntil: 'domcontentloaded' })
    const video = page.locator('.t-brand-video video')
    await expect.poll(() => video.evaluate(player => player.readyState)).toBeGreaterThan(0)
    expect(await video.evaluate(player => ({ paused: player.paused, time: player.currentTime }))).toEqual({ paused: true, time: 0 })
    await page.getByRole('button', { name: 'Play video' }).click()
    await expect.poll(() => video.evaluate(player => player.currentTime)).toBeGreaterThan(0)
    if (reducedMotion === 'reduce') {
      await video.evaluate(player => { player.currentTime = player.duration - 0.4 })
      const banner = page.locator('.t-brand-video-banner')
      await expect(banner).toHaveCSS('opacity', '1')
      await expect(banner).toHaveCSS('transition-property', 'none')
    }
    expect(errors).toEqual([])
    await page.close()
    console.log(reducedMotion === 'reduce' ? 'Reduced motion passed' : 'Autoplay rejection passed')
  }

  const failurePage = await browser.newPage({ reducedMotion: 'reduce' })
  await failurePage.route('**/brand/hero-wide.png', route => route.abort())
  await failurePage.goto(base + '/en', { waitUntil: 'domcontentloaded' })
  const failureVideo = failurePage.locator('.t-brand-video video')
  await expect(failurePage.getByRole('button', { name: 'Image', exact: true })).toBeDisabled()
  await failurePage.getByRole('button', { name: 'Play video' }).click()
  await expect.poll(() => failureVideo.evaluate(player => player.currentTime)).toBeGreaterThan(0)
  await failureVideo.evaluate(player => { player.currentTime = player.duration - 0.4 })
  await expect(failurePage.getByRole('button', { name: 'Watch again' })).toBeVisible()
  await expect(failurePage.locator('.t-brand-video-banner')).toHaveCSS('opacity', '0')
  expect(await failureVideo.evaluate(player => player.ended && player.currentTime === player.duration)).toBe(true)
  await failurePage.close()
  console.log('Banner load failure leaves the final video frame visible')
} finally {
  await browser.close()
}
