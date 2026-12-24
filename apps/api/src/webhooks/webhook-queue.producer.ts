
import { Injectable } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import type { Queue, JobsOptions } from 'bullmq';

import { QUEUE_NAMES, JOB_NAMES } from '../queues/queue.constants.js';

@Injectable()
export class WebhookQueueProducer {
  constructor(
    @InjectQueue(QUEUE_NAMES.WEBHOOK_DELIVERY)
    private readonly queue: Queue,
  ) {}

  async enqueue(
    deliveryId: string,
    maxRetries = 5,
    manualRetry = false,
  ) {
    const jobId = manualRetry
      ? `webhook-${deliveryId}-manual-${crypto.randomUUID()}`
      : `webhook-${deliveryId}`;

    const options: JobsOptions = {
      jobId,
      attempts: Math.max(1, maxRetries + 1),
      backoff: {
        type: 'exponential',
        delay: 1000,
      },
      removeOnComplete: true,
      removeOnFail: false,
    };

    return this.queue.add(
      JOB_NAMES.DELIVER_WEBHOOK,
      { deliveryId, manualRetry },
      options,
    );
  }
}

