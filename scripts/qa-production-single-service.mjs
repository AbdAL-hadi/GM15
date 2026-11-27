import { createRequire } from 'node:module'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
const requireBackend = createRequire(new URL('../backend/package.json', import.meta.url))
const { MongoMemoryServer } = requireBackend('mongodb-memory-server')
const { createApp } = requireBackend('./dist/bootstrap.js')
const { parseEnv } = requireBackend('./dist/config/env.js')
const { createAdminAccount } = requireBackend('./dist/auth/create-admin-account.js')
const mongoose = requireBackend('mongoose')
process.chdir(resolve('backend'))
const mongo = await MongoMemoryServer.create({ instance: { dbName: 'thetia_deployment_smoke' } })
let app
try {
  const adminConnection = await mongoose.createConnection(mongo.getUri('thetia_deployment_smoke')).asPromise()
  try { await createAdminAccount(adminConnection, { name: 'Smoke Admin', email: 'smoke@example.com', password: 'test-password-at-least-12' }) }
  finally { await adminConnection.close() }
  const config = parseEnv({ NODE_ENV: 'production', PORT: '3001', FRONTEND_ORIGIN: 'https://zatia.onrender.com', MONGODB_URI: mongo.getUri('thetia_deployment_smoke'), SESSION_SECRET: 'test-only-secret-at-least-thirty-two-characters' })
  app = await createApp(config)
  await app.listen(0, '127.0.0.1')
  const base = `http://127.0.0.1:${app.getHttpServer().address().port}`
  const check = async (path, expectedStatus, expectedType) => {
    const response = await fetch(base + path, { headers: { Accept: 'text/html' } })
    if (response.status !== expectedStatus || !response.headers.get('content-type')?.includes(expectedType)) throw new Error(`${path}: ${response.status} ${response.headers.get('content-type')}`)
    return response
  }
  await check('/api/v1/health', 200, 'json')
  await check('/api/v1/ready', 200, 'json')
  await check('/api/v1/auth/me', 401, 'json')
  await check('/api/v1/not-a-route', 404, 'json')
  const html = await readFile(resolve('..', 'dist', 'index.html'), 'utf8')
  for (const path of ['/', '/admin', '/en/admin/products', '/en/p/example', '/choose']) {
    const response = await check(path, 200, 'html')
    if ((await response.text()) !== html) throw new Error(`${path}: wrong SPA document`)
  }
  const asset = html.match(/src="([^"]+\.js)"/)?.[1]
  if (!asset) throw new Error('Frontend bundle URL is missing')
  await check(asset, 200, 'javascript')
  const csrf = await fetch(base + '/api/v1/auth/csrf', { headers: { 'X-Forwarded-Proto': 'https' } })
  const token = (await csrf.json()).csrfToken
  const preCookie = csrf.headers.get('set-cookie')
  if (!token || !preCookie?.includes('Secure') || !preCookie.includes('HttpOnly')) throw new Error('Secure pre-session cookie missing')
  const login = await fetch(base + '/api/v1/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: config.frontendOrigin, 'X-Forwarded-Proto': 'https', 'X-CSRF-Token': token, Cookie: preCookie.split(';')[0] }, body: JSON.stringify({ email: 'smoke@example.com', password: 'test-password-at-least-12' }) })
  if (login.status !== 201 || !login.headers.get('set-cookie')?.includes('Secure')) throw new Error(`Production sign-in failed: ${login.status}`)
  const authCookie = login.headers.get('set-cookie').split(';')[0]
  const me = await fetch(base + '/api/v1/auth/me', { headers: { Cookie: authCookie, 'X-Forwarded-Proto': 'https' } })
  if (me.status !== 200) throw new Error(`Authenticated session failed: ${me.status}`)
  console.log('PRODUCTION_SINGLE_SERVICE_OK: SPA routes, asset, health, ready, API 404, anonymous auth 401, secure admin session')
} finally {
  await app?.close()
  await mongo.stop()
}
