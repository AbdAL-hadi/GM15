import { chromium, expect } from '@playwright/test'
import { mkdir } from 'node:fs/promises'

const base = process.env.HERO_QA_URL || 'http://127.0.0.1:5174'
const output = 'verification/screenshots/home-video'
await mkdir(output, { recursive: true })

const browser = await chromium.launch({ channel: 'msedge' })
try {
  for (const [width, height, path] of [[1440, 900, '/'], [390, 844, '/en']]) {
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
    const playback = hero.getByRole('button').first()
    const sound = hero.getByRole('button').last()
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
    await sound.click()
    await expect.poll(async () => (await state()).muted).toBe(true)
    const originalVideo = await video.elementHandle()
    const firstFrame = await frame()
    await expect.poll(async () => (await state()).ended, { timeout: 15000 }).toBe(true)
    expect((await state()).time).toBe((await state()).duration)
    await expect(playback).toHaveAccessibleName(path === '/' ? 'إعادة المشاهدة' : 'Watch again')
    const lastFrame = await frame()
    expect(lastFrame).not.toBe(firstFrame)
    await sound.click()
    await sound.click()
    expect(await state()).toMatchObject({ ended: true, paused: true, time: (await state()).duration })
    expect(await frame()).toBe(lastFrame)
    expect(await video.evaluate((current, original) => current === original, originalVideo)).toBe(true)
    expect(await video.getAttribute('poster')).toBeNull()
    const dimensions = await video.evaluate(player => {
      const { width, height } = player.getBoundingClientRect()
      return { ratio: width / height, naturalRatio: player.videoWidth / player.videoHeight, overflow: globalThis.document.documentElement.scrollWidth > globalThis.innerWidth }
    })
    expect(dimensions.ratio).toBeCloseTo(dimensions.naturalRatio, 2)
    expect(dimensions.overflow).toBe(false)
    await page.screenshot({ path: output + '/' + width + '-ended.png' })
    await playback.click()
    await expect.poll(async () => (await state()).paused).toBe(false)
    expect((await state()).time).toBeLessThan(2)
    expect(errors).toEqual([])
    await page.close()
    console.log(width + ': autoplay, pause/resume, mute, final frame, replay and layout passed')
  }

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
    expect(errors).toEqual([])
    await page.close()
    console.log(reducedMotion === 'reduce' ? 'Reduced motion passed' : 'Autoplay rejection passed')
  }
} finally {
  await browser.close()
}
