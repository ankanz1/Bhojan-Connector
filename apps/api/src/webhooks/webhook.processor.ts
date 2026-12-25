import { Injectable } from '@nestjs/common';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import type { Job } from 'bullmq';

import { PrismaService } from '../prisma/prisma.service.js';
import { QUEUE_NAMES } from '../queues/queue.constants.js';
import { sendWebhookHttpRequest } from './webhook-http-client.js';
import {
  classifyWebhookHttpStatus,
  getWebhookRetryDelay,
  parseRetryAfter,
  WebhookRetryError,
} from './webhook-retry-policy.js';

interface WebhookDeliveryJob {
  deliveryId: string;
  manualRetry?: boolean;
}

function webhookBackoffStrategy(
  attemptsMade: number,
  _type?: string,
  error?: Error,
): number {
  const retryAfterMs =
    error instanceof WebhookRetryError
      ? error.retryAfterMs
      : null;

  return getWebhookRetryDelay(attemptsMade, retryAfterMs);
}

@Processor(QUEUE_NAMES.WEBHOOK_DELIVERY, {
  concurrency: 5,
  settings: {
    backoffStrategy: webhookBackoffStrategy,
  },
})
@Injectable()
export class WebhookProcessor extends WorkerHost {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  private async updateIfOwner(
    ownership: { id: string; processingToken: string },
    data: Record<string, unknown>,
  ): Promise<boolean> {
    const result = await this.prisma.webhookDelivery.update({
      where: ownership,
      data,
    });

    return result !== null;
  }

  async process(job: Job<WebhookDeliveryJob>): Promise<void> {
    const { deliveryId } = job.data;

    const initialDelivery = await this.prisma.webhookDelivery.findUnique({
      where: { id: deliveryId },
      include: { endpoint: true },
    });

    if (!initialDelivery) return;

    const leaseMs = Math.min(
      initialDelivery.endpoint.timeoutMs + 30_000,
      90_000,
    );

    const token = await this.prisma.claimWebhookDelivery(
      deliveryId,
      leaseMs,
      job.data.manualRetry === true,
    );

    if (!token) return;

    const ownership = {
      id: deliveryId,
      processingToken: token,
    };

    const delivery = await this.prisma.webhookDelivery.findUnique({
      where: { id: deliveryId },
      include: { endpoint: true },
    });

    if (!delivery) return;

    if (!delivery.endpoint.isActive) {
      await this.updateIfOwner(ownership, {
        status: 'EXHAUSTED',
        errorMessage: 'Webhook endpoint is inactive',
        nextRetryAt: null,
        processingToken: null,
        processingStartedAt: null,
      });

      return;
    }

    const cycleAttempt = job.attemptsMade + 1;
    const maxCycleAttempts = job.opts.attempts ?? 1;

    let responseStatus: number | null = null;
    let responseBody: string | null = null;

    try {
      const response = await sendWebhookHttpRequest(
        delivery.endpoint.url,
        delivery.payload,
        deliveryId,
        delivery.endpoint.timeoutMs,
      );

      responseStatus = response.statusCode;
      responseBody = response.body;
      const classification = classifyWebhookHttpStatus(
        response.statusCode,
      );

      if (classification === 'SUCCESS') {
        await this.updateIfOwner(ownership, {
          status: 'DELIVERED',
          responseStatus: response.statusCode,
          responseBody,
          errorMessage: null,
          deliveredAt: new Date(),
          nextRetryAt: null,
          processingToken: null,
          processingStartedAt: null,
        });

        return;
      }

      const message =
        `Webhook returned HTTP ${response.statusCode}: ${responseBody}`;

      if (classification === 'PERMANENT') {
        await this.updateIfOwner(ownership, {
          status: 'EXHAUSTED',
          responseStatus: response.statusCode,
          responseBody,
          errorMessage: message.slice(0, 2000),
          nextRetryAt: null,
          processingToken: null,
          processingStartedAt: null,
        });

        return;
      }

      const retryAfterMs = parseRetryAfter(
        response.headers['retry-after'],
      );

      throw new WebhookRetryError(message, retryAfterMs);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Unknown delivery error';

      const retryAfterMs =
        error instanceof WebhookRetryError
          ? error.retryAfterMs
          : null;

      const retryDelayMs = getWebhookRetryDelay(
        cycleAttempt,
        retryAfterMs,
      );

      const exhausted = cycleAttempt >= maxCycleAttempts;

      const updated = await this.updateIfOwner(ownership, {
        status: exhausted ? 'EXHAUSTED' : 'FAILED',
        errorMessage: message.slice(0, 2000),
        responseStatus,
        responseBody: (responseBody ?? message).slice(0, 10_000),
        nextRetryAt: exhausted
          ? null
          : new Date(Date.now() + retryDelayMs),
        processingToken: null,
        processingStartedAt: null,
      });

      if (updated && !exhausted) {
        throw error;
      }
    }
  }
}
