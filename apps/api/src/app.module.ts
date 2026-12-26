import { QueuesModule } from './queues/queues.module.js';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import { APP_GUARD } from '@nestjs/core';
import { createObserveModule } from '@nestjs/observe';
import { TerminusModule } from '@nestjs/terminus';
import * as dotenv from 'dotenv';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

import { validateEnv } from './config/configuration.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { HealthModule } from './health/health.module.js';
import { AdaptersModule } from './adapters/adapters.module.js';
import { AuthModule } from './auth/auth.module.js';
import { UsersModule } from './users/users.module.js';
import { RestaurantsModule } from './restaurants/restaurants.module.js';
import { IntegrationsModule } from './integrations/integrations.module.js';
import { OrdersModule } from './orders/orders.module.js';
import { WebhooksModule } from './webhooks/webhooks.module.js';
import { JwtAuthGuard } from './auth/guards/jwt-auth.guard.js';

export const { ObserveModule, ObserveInstrument } = createObserveModule();

// Resolve path to .env file relative to project root
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const envPath = resolve(__dirname, '../../../.env');
const envLocalPath = resolve(__dirname, '../../../.env.local');

// Load environment variables
dotenv.config({ path: envPath });
dotenv.config({ path: envLocalPath });

@Module({
  imports: [
    // Configuration with validation
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnv,
      envFilePath: [],
    }),

    // Observability (first in imports)
    ObserveModule.forRoot({
      enabled: process.env.NODE_ENV === 'production',
      appKey: process.env.OBSERVE_APP_KEY ?? '',
      appSecret: process.env.OBSERVE_APP_SECRET ?? '',
      serviceId: 'bhojan-connector-api',
      http: {
        ignore: ['/health', '/ready'],
        getUserId: (req) => String(req.user?.id ?? 'anonymous'),
      },
    }),

    // Database
    PrismaModule,

    // Health checks
    TerminusModule.forRoot({ gracefulShutdownTimeoutMs: 2000 }),
    HealthModule,
    AdaptersModule,

    // Authentication (before rate limiting for per-user limits)
    AuthModule,

    // Rate limiting (after AuthModule so req.user is available)
    ThrottlerModule.forRoot({
      throttlers: [
        {
          ttl: Number(process.env.THROTTLE_TTL ?? 60000),
          limit: Number(process.env.THROTTLE_LIMIT ?? 100),
        },
      ],
      getTracker: (req) => (req.user ? `user:${req.user.id}` : `ip:${req.ip}`),
    }),

    // Feature modules
    UsersModule,
    RestaurantsModule,
    IntegrationsModule,
    OrdersModule,
    WebhooksModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
  ],
})
export class AppModule {}
