import { Inject, Injectable } from '@nestjs/common'
import type { Connection } from 'mongoose'
import { MONGO_CONNECTION } from './database.tokens'

export type Readiness = 'connected' | 'not-configured' | 'unavailable'

@Injectable()
export class DatabaseReadinessService {
  constructor(@Inject(MONGO_CONNECTION) private readonly connection: Connection | null) {}

  async check(): Promise<Readiness> {
    if (!this.connection) return 'not-configured'
    if (this.connection.readyState !== 1 || !this.connection.db) return 'unavailable'
    let timer: ReturnType<typeof setTimeout> | undefined
    try {
      await Promise.race([
        this.connection.db.admin().ping(),
        new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('ping timeout')), 1000) }),
      ])
      return 'connected'
    } catch { return 'unavailable' }
    finally { if (timer) clearTimeout(timer) }
  }
}
