import { resolve } from 'node:path'
import { config as loadDotEnv } from 'dotenv'

export interface AppConfig {
  port: number
  nodeEnv: 'development' | 'test' | 'production'
  frontendOrigin: string
  mongodbUri: string | null
  sessionSecret: string | null
  sessionTtlHours: number
}

export const APP_CONFIG = Symbol('APP_CONFIG')

export function parseEnv(source: NodeJS.ProcessEnv): AppConfig {
  const rawPort = source.PORT?.trim() || '3001'
  const port = Number(rawPort)
  if (!/^\d+$/.test(rawPort) || !Number.isSafeInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be an integer from 1 to 65535')

  const nodeEnv = source.NODE_ENV?.trim() || 'development'
  if (!['development', 'test', 'production'].includes(nodeEnv)) throw new Error('NODE_ENV must be development, test or production')

  const rawOrigin = source.FRONTEND_ORIGIN?.trim() || 'http://localhost:5173'
  let frontendOrigin: string
  try {
    const parsed = new URL(rawOrigin)
    if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password || parsed.pathname !== '/' || parsed.search || parsed.hash) throw new Error('invalid origin')
    frontendOrigin = parsed.origin
  } catch { throw new Error('FRONTEND_ORIGIN must be a single HTTP(S) origin') }

  const mongodbUri = source.MONGODB_URI?.trim() || null
  if (mongodbUri && !/^mongodb(?:\+srv)?:\/\//.test(mongodbUri)) throw new Error('MONGODB_URI must be a MongoDB connection string')
  if (nodeEnv === 'production' && !mongodbUri) throw new Error('MONGODB_URI is required in production')
  if (nodeEnv === 'production' && !frontendOrigin.startsWith('https://')) throw new Error('FRONTEND_ORIGIN must use HTTPS in production')
  const sessionSecret = source.SESSION_SECRET?.trim() || null
  if (mongodbUri && (!sessionSecret || sessionSecret.length < 32)) throw new Error('SESSION_SECRET must contain at least 32 characters when MongoDB is configured')
  const rawTtl = source.SESSION_TTL_HOURS?.trim() || '8'
  const sessionTtlHours = Number(rawTtl)
  if (!/^\d+$/.test(rawTtl) || !Number.isSafeInteger(sessionTtlHours) || sessionTtlHours < 1 || sessionTtlHours > 168) throw new Error('SESSION_TTL_HOURS must be from 1 to 168')
  return { port, nodeEnv: nodeEnv as AppConfig['nodeEnv'], frontendOrigin, mongodbUri, sessionSecret, sessionTtlHours }
}

export function loadEnv(): AppConfig {
  loadDotEnv({ path: resolve(process.cwd(), '.env'), quiet: true })
  return parseEnv(process.env)
}
