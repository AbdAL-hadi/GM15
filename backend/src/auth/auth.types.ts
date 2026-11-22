import type { Session, SessionData } from 'express-session'
import type { Request } from 'express'
import type { SafeAdminUser } from './admin-user.schema'

declare module 'express-session' {
  interface SessionData { adminUserId?: string; csrfToken?: string }
}

export type AdminRequest = Request & {
  session: Session & Partial<SessionData>
  adminUser?: SafeAdminUser
}
