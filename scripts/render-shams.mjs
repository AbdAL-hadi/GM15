import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdir } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'
import { createServer } from 'vite'

const root = fileURLToPath(new URL('../', import.meta.url))
const preview = process.argv.includes('--preview')
const size = preview ? 432 : 1080
const fps = preview ? 15 : 30
const frameCount = fps * 10
const output = resolve(process.env.SHAMS_OUTPUT || resolve(root, preview
  ? 'verification/shams-preview.mp4'
  : 'public/products/shams-showcase.mp4'))
await mkdir(dirname(output), { recursive: true })

const server = await createServer({
  root,
  configFile: false,
  server: { host: '127.0.0.1', port: 5196, strictPort: true, watch: null },
})
try {
  await server.listen()
  const browser = await chromium.launch({
    channel: process.env.SHAMS_RENDER_CHANNEL || 'msedge',
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  })
  try {
    const page = await browser.newPage({ viewport: { width: size, height: size } })
    page.on('pageerror', error => console.error(error.message))
    await page.goto('http://127.0.0.1:5196/render/shams/')
    await page.waitForFunction(() => typeof globalThis.renderShamsFrame === 'function')
    const encoder = spawn(process.env.SHAMS_FFMPEG || 'ffmpeg', [
      '-hide_banner', '-loglevel', 'error', '-y',
      '-f', 'image2pipe', '-framerate', String(fps), '-vcodec', 'mjpeg', '-i', 'pipe:0',
      '-an', '-vf', 'scale=in_range=full:out_range=limited,format=yuv420p',
      '-c:v', 'libx264', '-preset', 'fast', '-crf', '18', '-pix_fmt', 'yuv420p', '-color_range', 'tv',
      '-movflags', '+faststart', output,
    ], { stdio: ['pipe', 'inherit', 'inherit'] })
    const finished = once(encoder, 'exit').then(([code]) => {
      if (code !== 0) throw new Error(`FFmpeg exited with status ${code}`)
    })
    try {
      await Promise.all([finished, pipeline(async function* () {
        for (let frame = 0; frame < frameCount; frame++) {
          const jpeg = await page.evaluate(({ frame, fps, size }) => globalThis.renderShamsFrame(frame / fps, size), { frame, fps, size })
          yield Buffer.from(jpeg, 'base64')
          if ((frame + 1) % fps === 0) console.log(`Rendered ${(frame + 1) / fps}/10 seconds`)
        }
      }, encoder.stdin)])
    } finally {
      if (encoder.exitCode === null && encoder.signalCode === null) encoder.kill()
    }
    console.log(output)
  } finally {
    await browser.close()
  }
} finally {
  await server.close()
}
