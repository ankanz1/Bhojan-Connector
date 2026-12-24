import { WebhookQueueProducer } from './webhook-queue.producer.js';
import { Injectable, NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { z } from 'zod';
import { createHmac, timingSafeEqual } from 'crypto';
import type { RestaurantMember } from '../prisma/prisma-types.js';

// Webhook event types from Prisma schema
export const WebhookEvent = {
  ORDER_CREATED: 'ORDER_CREATED',
  ORDER_UPDATED: 'ORDER_UPDATED',
  ORDER_CANCELLED: 'ORDER_CANCELLED',
  ORDER_REFUNDED: 'ORDER_REFUNDED',
  PAYMENT_RECEIVED: 'PAYMENT_RECEIVED',
  DELIVERY_STATUS_CHANGED: 'DELIVERY_STATUS_CHANGED',
  MENU_UPDATED: 'MENU_UPDATED',
  RESTAURANT_UPDATED: 'RESTAURANT_UPDATED',
} as const;

export type WebhookEvent = (typeof WebhookEvent)[keyof typeof WebhookEvent];

const createWebhookEndpointSchema = z.object({
  url: z.string().url(),
  secret: z.string().min(16).max(256),
  events: z.array(z.nativeEnum(WebhookEvent)).min(1),
  restaurantId: z.string().uuid(),
  integrationId: z.string().uuid().optional(),
  timeoutMs: z.number().int().min(1000).max(60000).optional(),
  maxRetries: z.number().int().min(0).max(10).optional(),
});

const updateWebhookEndpointSchema = createWebhookEndpointSchema.partial();

type CreateWebhookEndpointDto = z.infer<typeof createWebhookEndpointSchema>;
type UpdateWebhookEndpointDto = z.infer<typeof updateWebhookEndpointSchema>;

interface WebhookPayload {
  eventType: WebhookEvent;
  timestamp: string;
  data: unknown;
}

@Injectable()
export class WebhooksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly webhookQueue: WebhookQueueProducer,
  ) {}

  async createEndpoint(userId: string, data: CreateWebhookEndpointDto) {
    const validated = createWebhookEndpointSchema.parse(data);

    // Verify ownership - user must be a member of the restaurant with allowed role
    await this.checkRestaurantPermission(validated.restaurantId, userId, ['OWNER', 'ADMIN', 'MANAGER']);

    if (validated.integrationId) {
      const integration = await this.prisma.integration.findUnique({
        where: { id: validated.integrationId },
      });
      if (!integration) {
        throw new NotFoundException('Integration not found');
      }
      if (integration.restaurantId !== validated.restaurantId) {
        throw new ForbiddenException('Integration does not belong to this restaurant');
      }
    }

    return this.prisma.webhookEndpoint.create({
      data: {
        ...validated,
      },
    });
  }

  async findAllEndpoints(userId: string, params?: { restaurantId?: string; integrationId?: string }) {
    // First verify user has access to this restaurant
    if (params?.restaurantId) {
      await this.checkRestaurantPermission(params.restaurantId, userId, ['OWNER', 'ADMIN', 'MANAGER']);
    } else {
      // Find restaurant member to get restaurantId
      const membership = await this.prisma.restaurantMember.findUnique({
        where: { userId },
      });
      if (!membership) {
        return [];
      }
      params = { restaurantId: membership.restaurantId };
    }

    return this.prisma.webhookEndpoint.findMany({
      where: params,
      orderBy: { createdAt: 'desc' },
    });
  }

  async findEndpointById(endpointId: string, userId: string) {
    const endpoint = await this.prisma.webhookEndpoint.findUnique({
      where: { id: endpointId },
      include: {
        deliveries: {
          orderBy: { createdAt: 'desc' },
          take: 20,
        },
      },
    });

    if (!endpoint) {
      throw new NotFoundException('Webhook endpoint not found');
    }

    // Verify user has permission through restaurant membership
    await this.checkRestaurantPermission(endpoint.restaurantId, userId, ['OWNER', 'ADMIN', 'MANAGER']);

    return endpoint;
  }

  async updateEndpoint(endpointId: string, userId: string, data: UpdateWebhookEndpointDto) {
    const endpoint = await this.findEndpointById(endpointId, userId);
    const validated = updateWebhookEndpointSchema.parse(data);

    if (validated.restaurantId && validated.restaurantId !== endpoint.restaurantId) {
      await this.checkRestaurantPermission(validated.restaurantId, userId, ['OWNER', 'ADMIN']);
    }

    if (validated.integrationId && validated.integrationId !== endpoint.integrationId) {
      const integration = await this.prisma.integration.findUnique({
        where: { id: validated.integrationId },
      });
      if (!integration) {
        throw new NotFoundException('Integration not found');
      }
      await this.checkRestaurantPermission(integration.restaurantId, userId, ['OWNER', 'ADMIN']);
    }

    return this.prisma.webhookEndpoint.update({
      where: { id: endpointId },
      data: validated,
    });
  }

  async deleteEndpoint(endpointId: string, userId: string) {
    await this.findEndpointById(endpointId, userId);
    await this.prisma.webhookEndpoint.delete({ where: { id: endpointId } });
    return { message: 'Webhook endpoint deleted successfully' };
  }

  async verifySignature(
    payload: string,
    signature: string,
    secret: string,
  ): Promise<boolean> {
    const normalizedSignature = signature?.replace(/^sha256=/i, '');

    if (
      !normalizedSignature ||
      !/^[a-f0-9]{64}$/i.test(normalizedSignature)
    ) {
      return false;
    }

    const expected = createHmac('sha256', secret)
      .update(payload)
      .digest();

    const provided = Buffer.from(normalizedSignature, 'hex');

    return (
      provided.length === expected.length &&
      timingSafeEqual(expected, provided)
    );
  }

  async processIncomingWebhook(
    endpointId: string,
    payload: WebhookPayload,
    signature: string,
    rawBody: string,
  ) {
    const endpoint = await this.prisma.webhookEndpoint.findUnique({
      where: { id: endpointId },
    });

    if (!endpoint || !endpoint.isActive) {
      throw new NotFoundException('Webhook endpoint not found or inactive');
    }

    const isValid = await this.verifySignature(
      rawBody,
      signature,
      endpoint.secret,
    );

    if (!isValid) {
      throw new BadRequestException('Invalid webhook signature');
    }

    if (!endpoint.events.includes(payload.eventType)) {
      throw new BadRequestException(
        `Event type ${payload.eventType} not subscribed`,
      );
    }

    const delivery = await this.prisma.webhookDelivery.create({
      data: {
        endpointId,
        eventType: payload.eventType,
        payload: payload as any,
        attempt: 0,
        status: 'PENDING',
        nextRetryAt: new Date(),
      },
    });

    try {
      await this.webhookQueue.enqueue(
        delivery.id,
        endpoint.maxRetries,
      );
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Queue submission failed';

      await this.prisma.webhookDelivery.update({
        where: { id: delivery.id },
        data: {
          status: 'FAILED',
          errorMessage: `Queue submission failed: ${message}`.slice(0, 2000),
          nextRetryAt: new Date(),
        },
      });

      throw new BadRequestException(
        'Webhook was recorded but could not be queued. It can be retried.',
      );
    }

    return {
      success: true,
      deliveryId: delivery.id,
      status: 'QUEUED',
    };
  }

  async retryFailedDeliveries(userId: string, limit = 100) {
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
      throw new BadRequestException('Limit must be between 1 and 100');
    }

    const memberships = await this.prisma.restaurantMember.findMany({
      where: {
        userId,
        leftAt: null,
        role: { in: ['OWNER', 'ADMIN', 'MANAGER'] },
      },
      select: { restaurantId: true },
    });

    const restaurantIds = memberships.map(
      (membership) => membership.restaurantId,
    );

    if (restaurantIds.length === 0) {
      throw new ForbiddenException('No authorized restaurant membership');
    }

    const failedDeliveries = await this.prisma.webhookDelivery.findMany({
      where: {
        status: { in: ['FAILED', 'EXHAUSTED'] },
        OR: [
          { status: 'EXHAUSTED' },
          { nextRetryAt: { lte: new Date() } },
        ],
        endpoint: {
          restaurantId: { in: restaurantIds },
          isActive: true,
        },
      },
      take: limit,
      orderBy: { createdAt: 'asc' },
      include: { endpoint: true },
    });

    const results = await Promise.allSettled(
      failedDeliveries.map((delivery) =>
        this.webhookQueue.enqueue(
          delivery.id,
          delivery.endpoint.maxRetries,
          true,
        ),
      ),
    );

    const queued = results.filter(
      (result) => result.status === 'fulfilled',
    ).length;

    return {
      selected: failedDeliveries.length,
      queued,
      failed: results.length - queued,
    };
  }

  async getDeliveryStats(endpointId: string, userId: string) {
    await this.findEndpointById(endpointId, userId);

    const [total, delivered, failed, pending] = await Promise.all([
      this.prisma.webhookDelivery.count({ where: { endpointId } }),
      this.prisma.webhookDelivery.count({ where: { endpointId, status: 'DELIVERED' } }),
      this.prisma.webhookDelivery.count({ where: { endpointId, status: 'FAILED' } }),
      this.prisma.webhookDelivery.count({ where: { endpointId, status: 'PENDING' } }),
    ]);

    return { total, delivered, failed, pending };
  }

  private async checkRestaurantPermission(restaurantId: string, userId: string, allowedRoles: string[]) {
    const membership = await this.prisma.restaurantMember.findUnique({
      where: {
        userId_restaurantId: { userId, restaurantId },
        leftAt: null,
      },
    });

    if (!membership || !allowedRoles.includes(membership.role)) {
      throw new ForbiddenException('Insufficient permissions');
    }
  }
}
