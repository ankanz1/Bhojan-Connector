
import type { ConfigService } from '@nestjs/config';

export function createRedisOptions(configService: ConfigService) {
  return {
    host: configService.get<string>('REDIS_HOST', 'localhost'),
    port: configService.get<number>('REDIS_PORT', 56400),
    password: configService.get<string>('REDIS_PASSWORD') || undefined,
    db: configService.get<number>('REDIS_DB', 0),

    // Required for BullMQ blocking connections.
    maxRetriesPerRequest: null as null,

    enableReadyCheck: true,
    connectTimeout: 10_000,

    retryStrategy: (times: number) => Math.min(times * 500, 5_000),
  };
}

