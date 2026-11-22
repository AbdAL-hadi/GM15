import { Schema } from 'mongoose'

export interface AdminUserRecord {
  email: string
  emailNormalized: string
  name: string
  passwordHash: string
  role: 'admin'
  status: 'active' | 'disabled'
  createdAt: Date
  updatedAt: Date
}

export const ADMIN_USER_COLLECTION = 'admin_users'
export const ADMIN_USER_MODEL = 'AdminUser'
export const adminUserSchema = new Schema<AdminUserRecord>({
  email: { type: String, required: true },
  emailNormalized: { type: String, required: true },
  name: { type: String, required: true },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ['admin'], required: true },
  status: { type: String, enum: ['active', 'disabled'], required: true },
}, { timestamps: true, collection: ADMIN_USER_COLLECTION, autoIndex: false })
adminUserSchema.index({ emailNormalized: 1 }, { unique: true, name: 'admin_email_unique' })

export function normalizeEmail(email: string): string { return email.trim().toLowerCase() }
export function validEmail(email: string): boolean { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254 }

export interface SafeAdminUser { id: string; email: string; name: string; role: string; status: 'active' }
