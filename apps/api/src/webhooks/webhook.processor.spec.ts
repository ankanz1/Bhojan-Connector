import { beforeEach, describe, expect, it, vi } from 'vitest';

import { PrismaService } from '../prisma/prisma.service.js';
import { sendWebhookHttpRequest } from './webhook-http-client.js';
import { WebhookProcessor } from './webhook.processor.js';

vi.mock('./webhook-http-client.js', () => ({
  sendWebhookHttpRequest: vi.fn(),
}));

describe('WebhookProcessor', () => {
  const deliveryId = 'delivery-123';
  const processingToken = 'processing-token-123';

  const endpoint = {
    url: 'https://webhook.example.com/orders',
    timeoutMs: 10_000,
    isActive: true,
  };

  const delivery = {
    id: deliveryId,
    payload: { event: 'ORDER_CREATED' },
    endpoint,
  };

  let processor: WebhookProcessor;
  let prisma: {
    webhookDelivery: {
      findUnique: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
    };
    claimWebhookDelivery: ReturnType<typeof vi.fn>;
  };

  let job: {
    data: { deliveryId: string; manualRetry?: boolean };
    attemptsMade: number;
    opts: { attempts: number };
  };

  beforeEach(() => {
    vi.clearAllMocks();

    prisma = {
      webhookDelivery: {
        findUnique: vi.fn()
          .mockResolvedValueOnce(delivery)
          .mockResolvedValueOnce(delivery),
        update: vi.fn().mockResolvedValue({ id: deliveryId }),
      },
      claimWebhookDelivery: vi.fn().mockResolvedValue(processingToken),
    };

    processor = new WebhookProcessor(
      prisma as unknown as PrismaService,
    );

    job = {
      data: { deliveryId },
      attemptsMade: 0,
      opts: { attempts: 6 },
    };
  });

  it('marks a successful HTTP response as DELIVERED', async () => {
    vi.mocked(sendWebhookHttpRequest).mockResolvedValue({
      statusCode: 200,
      headers: {},
      body: '{"success":true}',
    });

    await processor.process(job as never);

    expect(prisma.claimWebhookDelivery).toHaveBeenCalledWith(
      deliveryId,
      40_000,
      false,
    );

    expect(prisma.webhookDelivery.update).toHaveBeenCalledWith({
      where: {
        id: deliveryId,
        processingToken,
      },
      data: expect.objectContaining({
        status: 'DELIVERED',
        responseStatus: 200,
        responseBody: '{"success":true}',
        processingToken: null,
      }),
    });
  });

  it('marks permanent HTTP errors as EXHAUSTED without retrying', async () => {
    vi.mocked(sendWebhookHttpRequest).mockResolvedValue({
      statusCode: 400,
      headers: {},
      body: 'Bad request',
    });

    await processor.process(job as never);

    expect(prisma.webhookDelivery.update).toHaveBeenCalledWith({
      where: {
        id: deliveryId,
        processingToken,
      },
      data: expect.objectContaining({
        status: 'EXHAUSTED',
        responseStatus: 400,
        errorMessage: expect.stringContaining('HTTP 400'),
        nextRetryAt: null,
      }),
    });
  });

  it('retries HTTP 503 responses', async () => {
    vi.mocked(sendWebhookHttpRequest).mockResolvedValue({
      statusCode: 503,
      headers: {},
      body: 'Service unavailable',
    });

    await expect(processor.process(job as never)).rejects.toThrow(
      'Webhook returned HTTP 503',
    );

    expect(prisma.webhookDelivery.update).toHaveBeenCalledWith({
      where: {
        id: deliveryId,
        processingToken,
      },
      data: expect.objectContaining({
        status: 'FAILED',
        responseStatus: 503,
        responseBody: 'Service unavailable',
      }),
    });
  });

  it('respects Retry-After for retryable HTTP responses', async () => {
    vi.mocked(sendWebhookHttpRequest).mockResolvedValue({
      statusCode: 429,
      headers: { 'retry-after': '30' },
      body: 'Rate limited',
    });

    const before = Date.now();

    await expect(processor.process(job as never)).rejects.toThrow(
      'Webhook returned HTTP 429',
    );

    const updateCall = prisma.webhookDelivery.update.mock.calls[0]![0];
    const nextRetryAt = updateCall.data.nextRetryAt as Date;

    expect(nextRetryAt.getTime() - before).toBeGreaterThanOrEqual(29_900);
    expect(nextRetryAt.getTime() - before).toBeLessThanOrEqual(30_100);
  });

  it('marks the final failed attempt as EXHAUSTED', async () => {
    job.attemptsMade = 5;

    vi.mocked(sendWebhookHttpRequest).mockResolvedValue({
      statusCode: 503,
      headers: {},
      body: 'Service unavailable',
    });

    await expect(processor.process(job as never)).resolves.toBeUndefined();

    expect(prisma.webhookDelivery.update).toHaveBeenCalledWith({
      where: {
        id: deliveryId,
        processingToken,
      },
      data: expect.objectContaining({
        status: 'EXHAUSTED',
        nextRetryAt: null,
      }),
    });
  });

  it('does not send a request when the delivery cannot be claimed', async () => {
    prisma.claimWebhookDelivery.mockResolvedValue(null);

    await processor.process(job as never);

    expect(sendWebhookHttpRequest).not.toHaveBeenCalled();
    expect(prisma.webhookDelivery.update).not.toHaveBeenCalled();
  });

  it('does not update a delivery after losing processing ownership', async () => {
    prisma.webhookDelivery.update.mockResolvedValue(null);

    vi.mocked(sendWebhookHttpRequest).mockResolvedValue({
      statusCode: 200,
      headers: {},
      body: 'OK',
    });

    await processor.process(job as never);

    expect(prisma.webhookDelivery.update).toHaveBeenCalledWith({
      where: {
        id: deliveryId,
        processingToken,
      },
      data: expect.objectContaining({
        status: 'DELIVERED',
      }),
    });
  });

  it('does not retry when the endpoint is inactive', async () => {
    const inactiveDelivery = {
      ...delivery,
      endpoint: { ...endpoint, isActive: false },
    };

    prisma.webhookDelivery.findUnique
      .mockReset()
      .mockResolvedValueOnce(inactiveDelivery)
      .mockResolvedValueOnce(inactiveDelivery);

    await processor.process(job as never);

    expect(sendWebhookHttpRequest).not.toHaveBeenCalled();
    expect(prisma.webhookDelivery.update).toHaveBeenCalledWith({
      where: {
        id: deliveryId,
        processingToken,
      },
      data: expect.objectContaining({
        status: 'EXHAUSTED',
        errorMessage: 'Webhook endpoint is inactive',
      }),
    });
  });

  it('marks network failures as retryable', async () => {
    vi.mocked(sendWebhookHttpRequest).mockRejectedValue(
      new Error('Connection refused'),
    );

    await expect(processor.process(job as never)).rejects.toThrow(
      'Connection refused',
    );

    expect(prisma.webhookDelivery.update).toHaveBeenCalledWith({
      where: {
        id: deliveryId,
        processingToken,
      },
      data: expect.objectContaining({
        status: 'FAILED',
        errorMessage: 'Connection refused',
      }),
    });
  });
});
