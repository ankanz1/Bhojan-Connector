import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { ConfigService } from '@nestjs/config';

import { createRedisOptions } from './queue.config.js';
import { QUEUE_NAMES } from './queue.constants.js';

@Module({
  imports: [
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        connection: createRedisOptions(configService),
      }),
    }),

    BullModule.registerQueue(
      { name: QUEUE_NAMES.ORDER_INGESTION },
      { name: QUEUE_NAMES.ORDER_PROCESSING },
      { name: QUEUE_NAMES.WEBHOOK_DELIVERY },
      { name: QUEUE_NAMES.INTEGRATION_SYNC },
    ),
  ],
  exports: [BullModule],
})
export class QueuesModule {}
