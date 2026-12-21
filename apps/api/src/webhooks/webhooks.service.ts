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
  constructor(private readonly prisma: PrismaService) {}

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

  async verifySignature(payload: string, signature: string, secret: string): Promise<boolean> {
    const expectedSignature = createHmac('sha256', secret).update(payload).digest('hex');
    const providedSignature = signature.replace('sha256=', '');

    // Use timing-safe comparison to prevent timing attacks
    return timingSafeEqual(
      Buffer.from(expectedSignature),
      Buffer.from(providedSignature),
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

    // Verify signature
    const isValid = await this.verifySignature(rawBody, signature, endpoint.secret);
    if (!isValid) {
      throw new BadRequestException('Invalid webhook signature');
    }

    // Check if event type is subscribed
    if (!endpoint.events.includes(payload.eventType) && !endpoint.events.includes('*')) {
      throw new BadRequestException(`Event type ${payload.eventType} not subscribed`);
    }

    // Create delivery record
    const delivery = await this.prisma.webhookDelivery.create({
      data: {
        endpointId,
        eventType: payload.eventType,
        payload: payload as any,
        attempt: 1,
        nextRetryAt: new Date(Date.now() + 60000), // 1 minute
      },
    });

    // Attempt delivery (in a real implementation, this would be async via queue)
    await this.attemptDelivery(delivery.id, endpoint.url);

    return { success: true, deliveryId: delivery.id };
  }

  async attemptDelivery(deliveryId: string, url: string): Promise<boolean> {
    const delivery = await this.prisma.webhookDelivery.findUnique({
      where: { id: deliveryId },
      include: { endpoint: true },
    });

    if (!delivery) {
      return false;
    }

    // Check if already successfully delivered
    if (delivery.status === 'DELIVERED') {
      return true;
    }

    // Get max retries from the endpoint
    const maxAttempts = delivery.endpoint?.maxRetries ?? 5;

    if (delivery.attempt >= maxAttempts && delivery.status === 'EXHAUSTED') {
      return false;
    }

    const newStatus = delivery.attempt >= maxAttempts ? 'EXHAUSTED' : 'PENDING';

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'Bhojan-Connector/1.0',
        },
        body: JSON.stringify(delivery.payload),
        // Timeout after 30 seconds
        signal: AbortSignal.timeout(30000),
      });

      const responseBody = await response.text();
      const isSuccess = response.ok;

      await this.prisma.webhookDelivery.update({
        where: { id: deliveryId },
        data: {
          responseStatus: response.status,
          responseBody,
          status: isSuccess ? 'DELIVERED' : 'FAILED',
          deliveredAt: isSuccess ? new Date() : delivery.deliveredAt,
          attempt: { increment: 1 },
          nextRetryAt: isSuccess ? null : new Date(Date.now() + Math.min(delivery.attempt * 60000, 3600000)),
        },
      });

      return isSuccess;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';

      await this.prisma.webhookDelivery.update({
        where: { id: deliveryId },
        data: {
          responseBody: errorMessage,
          status: newStatus,
          attempt: { increment: 1 },
          nextRetryAt: new Date(Date.now() + Math.min(delivery.attempt * 60000, 3600000)),
        },
      });
      return false;
    }
  }

  async retryFailedDeliveries(limit = 100) {
    const now = new Date();
    const failedDeliveries = await this.prisma.webhookDelivery.findMany({
      where: {
        status: 'FAILED',
        attempt: { lt: 5 }, // maxRetries default
        nextRetryAt: { lte: now },
      },
      take: limit,
      include: {
        endpoint: true,
      },
    });

    const results = await Promise.allSettled(
      failedDeliveries.map((delivery) => this.attemptDelivery(delivery.id, delivery.endpoint.url)),
    );

    return {
      attempted: failedDeliveries.length,
      succeeded: results.filter((r) => r.status === 'fulfilled' && r.value).length,
      failed: results.filter((r) => r.status === 'rejected' || (r.status === 'fulfilled' && !r.value)).length,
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
      },
    });

    if (!membership || !allowedRoles.includes(membership.role)) {
      throw new ForbiddenException('Insufficient permissions');
    }
  }
}