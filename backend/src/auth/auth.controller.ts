import { Body, Controller, Get, Inject, Post, Req, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common'
import { randomBytes } from 'node:crypto'
import type { Session } from 'express-session'
import { AuthService } from './auth.service'
import { LoginDto } from './login.dto'
import { Public } from './public.decorator'
import type { AdminRequest } from './auth.types'
import { APP_CONFIG, type AppConfig } from '../config/env'

function regenerate(session: Session): Promise<void> {
  return new Promise((resolve, reject) => session.regenerate(error => error ? reject(error) : resolve()))
}
function save(session: Session): Promise<void> {
  return new Promise((resolve, reject) => session.save(error => error ? reject(error) : resolve()))
}
function destroy(session: Session): Promise<void> {
  return new Promise((resolve, reject) => session.destroy(error => error ? reject(error) : resolve()))
}

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService, @Inject(APP_CONFIG) private readonly config: AppConfig) {}

  @Public()
  @Get('csrf')
  async csrf(@Req() request: AdminRequest) {
    if (!request.session) throw new ServiceUnavailableException('Authentication database unavailable')
    if (!request.session.csrfToken) {
      request.session.csrfToken = randomBytes(32).toString('base64url')
      await save(request.session)
    }
    return { csrfToken: request.session.csrfToken }
  }

  @Public()
  @Post('login')
  async login(@Req() request: AdminRequest, @Body() body: LoginDto) {
    const user = await this.auth.authenticate(body.email, body.password)
    await regenerate(request.session)
    request.session.adminUserId = user.id
    request.session.csrfToken = randomBytes(32).toString('base64url')
    await save(request.session)
    return { user, csrfToken: request.session.csrfToken }
  }

  @Get('me')
  me(@Req() request: AdminRequest) {
    if (!request.adminUser) throw new UnauthorizedException()
    return { user: request.adminUser }
  }

  @Public()
  @Post('logout')
  async logout(@Req() request: AdminRequest) {
    if (request.session) await destroy(request.session)
    request.res?.clearCookie('thetia.admin.sid', { path: '/api/v1', httpOnly: true, sameSite: 'lax', secure: this.config.nodeEnv === 'production' })
    return { status: 'logged_out' }
  }
}
