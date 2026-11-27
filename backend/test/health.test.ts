import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import type { Connection } from 'mongoose'
import { createApp } from '../src/bootstrap'
import { parseEnv } from '../src/config/env'
import { DatabaseReadinessService } from '../src/database/database-readiness.service'

const openApps: Array<{ close(): Promise<void> }> = []
after(async () => { await Promise.all(openApps.map(app => app.close())) })

async function start(uri: string | null = null) {
  const config = parseEnv({ NODE_ENV: 'test', FRONTEND_ORIGIN: 'http://localhost:5173', ...(uri ? { MONGODB_URI: uri, SESSION_SECRET: 'test-only-secret-that-is-long-enough-to-be-valid' } : {}) })
  const app = await createApp(config)
  openApps.push(app)
  await app.listen(0, '127.0.0.1')
  const server = app.getHttpServer() as Server
  const port = (server.address() as AddressInfo).port
  return { app, server, origin: `http://127.0.0.1:${port}` }
}

test('environment defaults and validation never echo a MongoDB URI', () => {
  assert.deepEqual(parseEnv({}), { port: 3001, nodeEnv: 'development', frontendOrigin: 'http://localhost:5173', mongodbUri: null, sessionSecret: null, sessionTtlHours: 8 })
  assert.throws(() => parseEnv({ PORT: '0' }), /PORT/)
  assert.throws(() => parseEnv({ FRONTEND_ORIGIN: 'https://example.com/path' }), /FRONTEND_ORIGIN/)
  assert.throws(() => parseEnv({ MONGODB_URI: 'secret-password' }), error => error instanceof Error && !error.message.includes('secret-password'))
  assert.throws(() => parseEnv({ MONGODB_URI: 'mongodb://localhost/auth' }), /SESSION_SECRET/)
  assert.throws(() => parseEnv({ NODE_ENV: 'production', FRONTEND_ORIGIN: 'https://zatia.onrender.com' }), /MONGODB_URI/)
  assert.throws(() => parseEnv({ NODE_ENV: 'production', FRONTEND_ORIGIN: 'http://localhost:5173', MONGODB_URI: 'mongodb://localhost/auth', SESSION_SECRET: 'test-only-secret-that-is-long-enough-to-be-valid' }), /FRONTEND_ORIGIN/)
})

test('health works without MongoDB, ready is 503, and closing releases the listener', async () => {
  const { app, server, origin } = await start()
  const health = await fetch(`${origin}/api/v1/health`)
  assert.equal(health.status, 200)
  assert.deepEqual(await health.json(), { status: 'ok' })
  const ready = await fetch(`${origin}/api/v1/ready`)
  assert.equal(ready.status, 503)
  assert.deepEqual(await ready.json(), { statusCode: 503, message: 'Database connection is not configured' })
  assert.equal((await fetch(`${origin}/api/v1/auth/csrf`)).status, 503)
  const missing = await fetch(`${origin}/api/v1/does-not-exist`)
  assert.equal(missing.status, 404)
  assert.deepEqual(await missing.json(), { statusCode: 404, message: 'Route not found' })
  const cors = await fetch(`${origin}/api/v1/health`, { method: 'OPTIONS', headers: { Origin: 'http://localhost:5173', 'Access-Control-Request-Method': 'GET' } })
  assert.equal(cors.headers.get('access-control-allow-origin'), 'http://localhost:5173')
  assert.equal(cors.headers.get('access-control-allow-credentials'), 'true')
  await app.close()
  assert.equal(server.listening, false)
})

test('unreachable configured MongoDB keeps health up and ready bounded without exposing credentials', async () => {
  const secret = 'test-secret-do-not-log'
  const { app, server, origin } = await start(`mongodb://demo:${secret}@127.0.0.1:1/thetia_test`)
  assert.equal((await fetch(`${origin}/api/v1/health`)).status, 200)
  const began = Date.now()
  const ready = await fetch(`${origin}/api/v1/ready`)
  assert.equal(ready.status, 503)
  assert.ok(Date.now() - began < 2500)
  const body = await ready.text()
  assert.ok(body.includes('Database connection is unavailable'))
  assert.ok(!body.includes(secret) && !body.includes('mongodb://'))
  await app.close()
  assert.equal(server.listening, false)
})

test('readiness uses an actual ping when a connection is marked connected (mocked connection)', async () => {
  let called = 0
  const connected = { readyState: 1, db: { admin: () => ({ ping: async () => { called++; return { ok: 1 } } }) } } as unknown as Connection
  assert.equal(await new DatabaseReadinessService(connected).check(), 'connected')
  assert.equal(called, 1)
  const failed = { readyState: 1, db: { admin: () => ({ ping: async () => { throw Error('private driver detail') } }) } } as unknown as Connection
  assert.equal(await new DatabaseReadinessService(failed).check(), 'unavailable')
  const absent = new DatabaseReadinessService(null)
  assert.equal(await absent.check(), 'not-configured')
})
