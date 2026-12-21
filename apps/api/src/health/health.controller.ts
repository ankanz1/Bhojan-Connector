import { Controller, Get } from '@nestjs/common';
import { HealthCheck, HealthCheckService, HealthIndicatorService } from '@nestjs/terminus';
import { queryRawSingle } from '../prisma/db.js';
import { Public } from '../common/decorators/public.decorator.js';
import { SkipThrottle } from '@nestjs/throttler';

@Controller()
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly healthIndicator: HealthIndicatorService,
  ) {}

  @Get('health')
  @Public()
  @SkipThrottle()
  live() {
    return { status: 'ok', timestamp: new Date().toISOString() };
  }

  @Get('ready')
  @Public()
  @SkipThrottle()
  @HealthCheck()
  async ready() {
    return this.health.check([
      () => this.healthIndicator.check('database').attempt(async () => {
        // Use the new queryRawSingle function
        await queryRawSingle('SELECT 1');
        return 'database';
      }).withTimeout(2000),
    ]);
  }
}