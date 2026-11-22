import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import { IS_PUBLIC } from './public.decorator'
import { AuthService } from './auth.service'
import type { AdminRequest } from './auth.types'

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly reflector: Reflector, private readonly auth: AuthService) {}
  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [context.getHandler(), context.getClass()])) return true
    const request = context.switchToHttp().getRequest<AdminRequest>()
    if (!request.session?.adminUserId) throw new UnauthorizedException()
    if (request.session.cookie.expires && new Date(request.session.cookie.expires).getTime() <= Date.now()) throw new UnauthorizedException()
    const user = await this.auth.findActive(request.session.adminUserId)
    if (!user) throw new UnauthorizedException()
    if (user.role !== 'admin') throw new ForbiddenException()
    request.adminUser = user
    return true
  }
}
