import { Controller, Get, ServiceUnavailableException } from '@nestjs/common'
import { DatabaseReadinessService } from '../database/database-readiness.service'
import { Public } from '../auth/public.decorator'

@Public()
@Controller()
export class HealthController {
  constructor(private readonly database: DatabaseReadinessService) {}

  @Get('health')
  health() { return { status: 'ok' } }

  @Get('ready')
  async ready() {
    const state = await this.database.check()
    if (state === 'not-configured') throw new ServiceUnavailableException('Database connection is not configured')
    if (state !== 'connected') throw new ServiceUnavailableException('Database connection is unavailable')
    return { status: 'ready', database: 'connected' }
  }
}
