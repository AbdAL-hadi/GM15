import * as argon2 from 'argon2'
import type { Connection, Model } from 'mongoose'
import { ADMIN_USER_MODEL, adminUserSchema, normalizeEmail, validEmail, type AdminUserRecord } from './admin-user.schema'

export async function createAdminAccount(connection: Connection, input: { name: string; email: string; password: string }): Promise<void> {
  const name = input.name.trim()
  const email = input.email.trim()
  if (name.length < 2 || name.length > 120 || !validEmail(email) || input.password.length < 12 || input.password.length > 1024) throw new Error('Invalid admin account details')
  const model = connection.models[ADMIN_USER_MODEL] as Model<AdminUserRecord> || connection.model<AdminUserRecord>(ADMIN_USER_MODEL, adminUserSchema)
  await model.createIndexes()
  const emailNormalized = normalizeEmail(email)
  if (await model.exists({ emailNormalized })) throw new Error('An admin with this email already exists')
  const passwordHash = await argon2.hash(input.password, { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 })
  try { await model.create({ name, email, emailNormalized, passwordHash, role: 'admin', status: 'active' }) }
  catch (error) {
    if (typeof error === 'object' && error && 'code' in error && error.code === 11000) throw new Error('An admin with this email already exists')
    throw error
  }
}
