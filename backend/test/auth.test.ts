import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { AddressInfo } from 'node:net'
import { MongoMemoryServer } from 'mongodb-memory-server'
import { createConnection } from 'mongoose'
import { createApp } from '../src/bootstrap'
import { parseEnv } from '../src/config/env'
import { ADMIN_USER_MODEL, adminUserSchema, type AdminUserRecord } from '../src/auth/admin-user.schema'
import { createAdminAccount } from '../src/auth/create-admin-account'

const frontendOrigin = 'http://127.0.0.1:5173'
const secret = 'integration-test-secret-of-at-least-thirty-two-characters'

function cookie(response: Response): string { return (response.headers.get('set-cookie') || '').split(';')[0] || '' }
async function start(uri: string) {
  const app = await createApp(parseEnv({ NODE_ENV: 'test', MONGODB_URI: uri, SESSION_SECRET: secret, FRONTEND_ORIGIN: frontendOrigin }))
  await app.listen(0, '127.0.0.1')
  const base = `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}/api/v1`
  for (let i = 0; i < 30; i++) {
    if ((await fetch(`${base}/ready`)).status === 200) return { app, base }
    await new Promise(resolve => setTimeout(resolve, 100))
  }
  throw new Error('Ephemeral MongoDB did not become ready')
}
async function getCsrf(base: string) {
  const response = await fetch(`${base}/auth/csrf`)
  assert.equal(response.status, 200)
  return { token: (await response.json() as { csrfToken: string }).csrfToken, cookie: cookie(response) }
}
async function login(base: string, auth: { token: string; cookie: string }, email: unknown, password: unknown, extra: Record<string, unknown> = {}) {
  return fetch(`${base}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': auth.token, Cookie: auth.cookie, Origin: frontendOrigin }, body: JSON.stringify({ email, password, ...extra }) })
}

test('Mongo-backed admin authentication and sessions (isolated ephemeral MongoDB)', async () => {
  const mongo = await MongoMemoryServer.create({ instance: { dbName: 'thetia_auth_test' } })
  const uri = mongo.getUri('thetia_auth_test')
  const connection = await createConnection(uri, { autoIndex: false }).asPromise()
  let running: Awaited<ReturnType<typeof start>> | undefined
  try {
    const users = connection.model<AdminUserRecord>(ADMIN_USER_MODEL, adminUserSchema)
    await users.createIndexes()
    await assert.rejects(() => createAdminAccount(connection, { name: 'Test Admin', email: 'short@example.com', password: 'short' }), /Invalid admin account details/)
    await assert.rejects(() => createAdminAccount(connection, { name: 'Test Admin', email: 'long@example.com', password: 'x'.repeat(1025) }), /Invalid admin account details/)
    await createAdminAccount(connection, { name: 'Test Admin', email: 'Admin@Example.com', password: 'correct-password-at-least-12' })
    const admin = await users.findOne({ emailNormalized: 'admin@example.com' }).select('+passwordHash').exec()
    assert.ok(admin)
    const hash = admin.passwordHash
    assert.ok(hash.startsWith('$argon2id$'))
    assert.notEqual(admin.passwordHash, 'correct-password-at-least-12')
    await assert.rejects(() => createAdminAccount(connection, { name: 'Duplicate', email: 'ADMIN@example.com', password: 'another-valid-password' }), /already exists/)
    const disabled = await users.create({ name: 'Disabled', email: 'disabled@example.com', emailNormalized: 'disabled@example.com', passwordHash: hash, role: 'admin', status: 'disabled' })
    running = await start(uri)
    const base = running.base
    assert.equal((await fetch(`${base}/auth/me`)).status, 401)
    const pre = await getCsrf(base)
    assert.ok(pre.cookie.startsWith('thetia.admin.sid='))
    assert.equal((await login(base, pre, 'admin@example.com', 'wrong')).status, 401)
    assert.equal((await login(base, pre, 'unknown@example.com', 'wrong')).status, 401)
    assert.equal((await login(base, pre, disabled.email, 'correct-password-at-least-12')).status, 401)
    assert.equal((await login(base, pre, { $ne: null }, 'wrong')).status, 400)
    assert.equal((await login(base, pre, 'admin@example.com', 'correct-password-at-least-12', { role: 'admin' })).status, 400)
    const missingCsrf = await fetch(`${base}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: pre.cookie }, body: JSON.stringify({ email: admin.email, password: 'correct-password-at-least-12' }) })
    assert.equal(missingCsrf.status, 403)
    const wrongOrigin = await fetch(`${base}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: pre.cookie, 'X-CSRF-Token': pre.token, Origin: 'https://evil.example' }, body: JSON.stringify({ email: admin.email, password: 'correct-password-at-least-12' }) })
    assert.equal(wrongOrigin.status, 403)
    const accepted = await login(base, pre, 'ADMIN@EXAMPLE.COM', 'correct-password-at-least-12')
    assert.equal(accepted.status, 201)
    const acceptedBody = await accepted.json() as { user: { name: string; role: string }; csrfToken: string }
    const acceptedText = JSON.stringify(acceptedBody)
    assert.equal(acceptedBody.user.name, 'Test Admin')
    assert.equal(acceptedBody.user.role, 'admin')
    assert.ok(!acceptedText.includes('passwordHash') && !acceptedText.includes(hash) && !acceptedText.includes('correct-password'))
    const sid = cookie(accepted)
    assert.notEqual(sid, pre.cookie)
    assert.match(accepted.headers.get('set-cookie') || '', /HttpOnly/i)
    assert.match(accepted.headers.get('set-cookie') || '', /SameSite=Lax/i)
    assert.equal((await fetch(`${base}/auth/me`, { headers: { Cookie: pre.cookie } })).status, 401)
    assert.equal((await fetch(`${base}/auth/me`, { headers: { Cookie: sid } })).status, 200)
    await running.app.close()
    running = await start(uri)
    assert.equal((await fetch(`${running.base}/auth/me`, { headers: { Cookie: sid } })).status, 200)
    assert.equal((await fetch(`${running.base}/auth/logout`, { method: 'POST', headers: { Cookie: sid } })).status, 403)
    const loggedOut = await fetch(`${running.base}/auth/logout`, { method: 'POST', headers: { Cookie: sid, 'X-CSRF-Token': acceptedBody.csrfToken, Origin: frontendOrigin } })
    assert.equal(loggedOut.status, 201)
    assert.equal((await fetch(`${running.base}/auth/me`, { headers: { Cookie: sid } })).status, 401)
    assert.equal((await fetch(`${running.base}/auth/logout`, { method: 'POST', headers: { Cookie: sid, 'X-CSRF-Token': acceptedBody.csrfToken } })).status, 401)
    const expiryPre = await getCsrf(running.base)
    const expiryLogin = await login(running.base, expiryPre, admin.email, 'correct-password-at-least-12')
    const expiryCookie = cookie(expiryLogin)
    await connection.db!.collection('admin_sessions').updateMany({}, { $set: { expires: new Date(0) } })
    assert.equal((await fetch(`${running.base}/auth/me`, { headers: { Cookie: expiryCookie } })).status, 401)
    const rolePre = await getCsrf(running.base)
    const roleLogin = await login(running.base, rolePre, admin.email, 'correct-password-at-least-12')
    await connection.db!.collection('admin_users').updateOne({ _id: admin._id }, { $set: { role: 'viewer' } })
    assert.equal((await fetch(`${running.base}/auth/me`, { headers: { Cookie: cookie(roleLogin) } })).status, 403)
    await connection.db!.collection('admin_users').updateOne({ _id: admin._id }, { $set: { role: 'admin', status: 'disabled' } })
    assert.equal((await fetch(`${running.base}/auth/me`, { headers: { Cookie: cookie(roleLogin) } })).status, 401)
    const ratePre = await getCsrf(running.base)
    let rateStatus = 0
    for (let i = 0; i < 10; i++) rateStatus = (await login(running.base, ratePre, 'rate-limit@example.com', 'wrong')).status
    assert.equal(rateStatus, 429)
  } finally {
    if (running) await running.app.close()
    await connection.close()
    await mongo.stop()
  }
})
