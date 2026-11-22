import { Inject, Injectable, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common'
import type { Connection, Model } from 'mongoose'
import * as argon2 from 'argon2'
import { randomBytes } from 'node:crypto'
import { MONGO_CONNECTION } from '../database/database.tokens'
import { ADMIN_USER_MODEL, adminUserSchema, type AdminUserRecord, type SafeAdminUser, normalizeEmail } from './admin-user.schema'

const invalidCredentials = () => new UnauthorizedException('Invalid credentials')

@Injectable()
export class AuthService {
  private readonly dummyHash = argon2.hash(randomBytes(32), { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 })
  constructor(@Inject(MONGO_CONNECTION) private readonly connection: Connection | null) {}

  private model(): Model<AdminUserRecord> {
    if (!this.connection || this.connection.readyState !== 1) throw new ServiceUnavailableException('Authentication database unavailable')
    return this.connection.models[ADMIN_USER_MODEL] as Model<AdminUserRecord> || this.connection.model<AdminUserRecord>(ADMIN_USER_MODEL, adminUserSchema)
  }

  async authenticate(email: string, password: string): Promise<SafeAdminUser> {
    const user = await this.model().findOne({ emailNormalized: normalizeEmail(email) }).select('+passwordHash').lean().exec()
    const hash = user?.passwordHash || await this.dummyHash
    let valid = false
    try { valid = await argon2.verify(hash, password) } catch { /* malformed hash is never accepted */ }
    if (!user || !valid || user.status !== 'active' || user.role !== 'admin') throw invalidCredentials()
    return { id: String(user._id), email: user.email, name: user.name, role: 'admin', status: 'active' }
  }

  async findActive(id: string): Promise<SafeAdminUser | null> {
    if (!/^[a-f\d]{24}$/i.test(id)) return null
    const user = await this.model().findById(id).lean().exec()
    if (!user || user.status !== 'active') return null
    return { id: String(user._id), email: user.email, name: user.name, role: user.role, status: 'active' }
  }
}
