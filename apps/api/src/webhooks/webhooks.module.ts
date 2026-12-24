import { Module } from '@nestjs/common';

import { WebhooksService } from './webhooks.service.js';
import { WebhooksController } from './webhooks.controller.js';
import { WebhookQueueProducer } from './webhook-queue.producer.js';
import { WebhookProcessor } from './webhook.processor.js';

import { PrismaModule } from '../prisma/prisma.module.js';
import { QueuesModule } from '../queues/queues.module.js';

@Module({
  imports: [
    PrismaModule,
    QueuesModule,
  ],
  controllers: [WebhooksController],
  providers: [
    WebhooksService,
    WebhookQueueProducer,
    WebhookProcessor,
  ],
  exports: [WebhooksService],
})
export class WebhooksModule {}
