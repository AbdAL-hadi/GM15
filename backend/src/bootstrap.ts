import 'reflect-metadata'
import { ValidationPipe } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import type { INestApplication } from '@nestjs/common'
import express from 'express'
import session from 'express-session'
import MongoStore from 'connect-mongo'
import { rateLimit, ipKeyGenerator } from 'express-rate-limit'
import { createHash, timingSafeEqual } from 'node:crypto'
import type { Request, Response } from 'express'
import { AppModule } from './app.module'
import { ApiExceptionFilter } from './common/api-exception.filter'
import type { AppConfig } from './config/env'
import type { AdminRequest } from './auth/auth.types'
import { MONGO_CONNECTION } from './database/database.tokens'
import type { Connection } from 'mongoose'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'

function csrfValid(request: AdminRequest, origin: string): boolean {
  if (request.headers.origin && request.headers.origin !== origin) return false
  const actual = request.headers['x-csrf-token']
  const expected = request.session?.csrfToken
  if (typeof actual !== 'string' || !expected) return false
  const a = Buffer.from(actual)
  const b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b)
}

export async function createApp(config: AppConfig): Promise<INestApplication> {
  // Keep framework/driver exceptions out of logs; main.ts prints only a generic startup failure.
  const app = await NestFactory.create(AppModule.register(config), { logger: false, abortOnError: false })
  app.setGlobalPrefix('api/v1')
  if (config.nodeEnv === 'production') app.getHttpAdapter().getInstance().set('trust proxy', 1)
  if (config.nodeEnv === 'production') {
    const webRoot = resolve(process.cwd(), '..', 'dist')
    const index = resolve(webRoot, 'index.html')
    if (!existsSync(index)) throw new Error('Frontend build is missing')
    const server = app.getHttpAdapter().getInstance() as express.Express
    const staticFiles = express.static(webRoot, { index: false, fallthrough: true })
    server.use((request: Request, response: Response, next: () => void) => {
      if (/^\/api\/v1(?:\/|$)/.test(request.path)) return next()
      staticFiles(request, response, next)
    })
    server.use((request: Request, response: Response, next: () => void) => {
      if (!['GET', 'HEAD'].includes(request.method) || /^\/api\/v1(?:\/|$)/.test(request.path)) return next()
      if (request.path.includes('.') || !request.accepts('html')) return next()
      response.sendFile(index)
    })
  }
  app.enableCors({ origin: config.frontendOrigin, methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'], allowedHeaders: ['Content-Type', 'X-CSRF-Token'], credentials: true })
  app.use(express.json({ limit: '256kb' }))
  const connection = app.get<Connection | null>(MONGO_CONNECTION)
  let sessionMiddleware: ReturnType<typeof session> | null = null
  app.use('/api/v1', (request: Request, response: Response, next: () => void) => {
    if (request.path === '/health' || request.path === '/ready') return next()
    if (!connection || connection.readyState !== 1 || !config.sessionSecret) {
      if (request.path.startsWith('/auth/')) return response.status(503).json({ statusCode: 503, message: 'Authentication database unavailable' })
      return next()
    }
    if (!sessionMiddleware) {
      const store = MongoStore.create({ client: connection.getClient(), collectionName: 'admin_sessions', ttl: config.sessionTtlHours * 3600, autoRemove: 'native' })
      store.on('error', () => { /* generic request failure; do not log database details */ })
      sessionMiddleware = session({
        name: 'thetia.admin.sid', secret: config.sessionSecret,
        store, resave: false, saveUninitialized: false, rolling: false,
        cookie: { httpOnly: true, sameSite: 'lax', secure: config.nodeEnv === 'production', path: '/api/v1', maxAge: config.sessionTtlHours * 3600_000 },
      })
    }
    sessionMiddleware(request, response, next)
  })
  const ipLimit = rateLimit({ windowMs: 15 * 60_000, limit: 20, standardHeaders: 'draft-8', legacyHeaders: false, keyGenerator: request => `ip:${ipKeyGenerator(request.ip || 'unknown')}`, message: { statusCode: 429, message: 'Too many login attempts' } })
  const accountLimit = rateLimit({ windowMs: 15 * 60_000, limit: 8, standardHeaders: 'draft-8', legacyHeaders: false, keyGenerator: request => {
    const email = typeof request.body?.email === 'string' ? request.body.email.trim().toLowerCase() : ''
    return email ? `account:${createHash('sha256').update(email).digest('hex')}` : `invalid:${ipKeyGenerator(request.ip || 'unknown')}`
  }, message: { statusCode: 429, message: 'Too many login attempts' } })
  app.use('/api/v1/auth/login', ipLimit, accountLimit)
  app.use('/api/v1', (request: AdminRequest, response: Response, next: () => void) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(request.method)) return next()
    if (request.path === '/auth/logout' && !request.session?.adminUserId) return response.status(401).json({ statusCode: 401, message: 'Not authenticated' })
    if (!csrfValid(request, config.frontendOrigin)) return response.status(403).json({ statusCode: 403, message: 'Invalid CSRF token' })
    next()
  })
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }))
  app.useGlobalFilters(new ApiExceptionFilter())
  app.enableShutdownHooks()
  return app
}
