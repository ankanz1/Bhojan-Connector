import { Injectable, NotFoundException, ConflictException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { normalizeOrderStatus } from '../adapters/mappers/order-status.mapper.js';
import { z } from 'zod';

export const orderItemSchema = z.object({
  externalItemId: z.string(),
  name: z.string(),
  quantity: z.number().int().positive(),
  unitPrice: z.number().int().nonnegative(), // in cents
  totalPrice: z.number().int().nonnegative(), // in cents
  modifiers: z.array(z.object({
    externalModifierId: z.string(),
    name: z.string(),
    quantity: z.number().int().positive(),
    unitPrice: z.number().int().nonnegative(),
    totalPrice: z.number().int().nonnegative(),
  })).optional(),
  notes: z.string().optional(),
});

export const customerSchema = z.object({
  name: z.string().optional(),
  phone: z.string().optional(),
  email: z.string().email().optional(),
  address: z.object({
    street: z.string().optional(),
    city: z.string().optional(),
    state: z.string().optional(),
    postalCode: z.string().optional(),
    country: z.string().optional(),
    coordinates: z.object({
      latitude: z.number(),
      longitude: z.number(),
    }).optional(),
  }).optional(),
});

export const paymentSchema = z.object({
  status: z.enum(['PENDING', 'PAID', 'FAILED', 'REFUNDED']),
  method: z.string().optional(),
  transactionId: z.string().optional(),
  amount: z.number().int().nonnegative(), // in cents
  paidAt: z.string().datetime().optional(),
});

export const createOrderSchema = z.object({
  externalOrderId: z.string().min(1),
  integrationId: z.string().uuid(),
  customer: customerSchema,
  items: z.array(orderItemSchema).min(1),
  subtotal: z.number().int().nonnegative(),
  taxAmount: z.number().int().nonnegative(),
  discountAmount: z.number().int().nonnegative(),
  totalAmount: z.number().int().positive(),
  currency: z.string().default('INR'),
  status: z.enum([
    'PLACED',
    'CONFIRMED',
    'PREPARING',
    'READY',
    'OUT_FOR_DELIVERY',
    'DELIVERED',
    'CANCELLED',
    'RECEIVED',
    'ACKNOWLEDGED',
    'READY_FOR_PICKUP',
    'COMPLETED',
    'REFUNDED',
    'FAILED',
  ]),
  platformStatus: z.string(),
  payment: paymentSchema,
  deliveryType: z.enum(['DELIVERY', 'PICKUP']),
  deliveryFee: z.number().int().nonnegative().default(0),
  platformMetadata: z.record(z.string(), z.any()).optional(),
  placedAt: z.string().datetime(),
  confirmedAt: z.string().datetime().optional(),
  readyAt: z.string().datetime().optional(),
  deliveredAt: z.string().datetime().optional(),
  cancelledAt: z.string().datetime().optional(),
  cancellationReason: z.string().optional(),
});

export const updateOrderStatusSchema = z.object({
  status: z.enum(['PLACED', 'CONFIRMED', 'PREPARING', 'READY', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED']),
  platformStatus: z.string().optional(),
  cancellationReason: z.string().optional(),
});

export type CreateOrderDto = z.infer<typeof createOrderSchema>;
export type UpdateOrderStatusDto = z.infer<typeof updateOrderStatusSchema>;
export type OrderItem = z.infer<typeof orderItemSchema>;
export type Customer = z.infer<typeof customerSchema>;
export type Payment = z.infer<typeof paymentSchema>;

@Injectable()
export class OrdersService {
  constructor(private readonly prisma: PrismaService) {}

  async create(restaurantId: string, userId: string, data: CreateOrderDto) {
    await this.checkRestaurantPermission(restaurantId, userId, ['OWNER', 'ADMIN', 'MANAGER', 'STAFF']);

    const validated = createOrderSchema.parse(data);

    // Check for duplicate order (idempotency)
    const existingOrder = await this.prisma.externalOrder.findUnique({
      where: {
        integrationId_externalOrderId: {
          integrationId: validated.integrationId,
          externalOrderId: validated.externalOrderId,
        },
      },
    });

    if (existingOrder) {
      throw new ConflictException('Order with this external ID already exists');
    }

    // Verify integration belongs to restaurant
    const integration = await this.prisma.integration.findUnique({
      where: { id: validated.integrationId },
    });

    if (!integration || integration.restaurantId !== restaurantId) {
      throw new ForbiddenException('Integration does not belong to this restaurant');
    }

    const canonicalStatus = normalizeOrderStatus(validated.status);
    if (!canonicalStatus) {
      throw new ConflictException(`Unsupported order status: ${validated.status}`);
    }

    // Generate internal order ID
    const internalOrderId = `ORD-${Date.now()}-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;

    return await this.prisma.$transaction(async (tx) => {
      const order = await tx.externalOrder.create({
        data: {
          integrationId: validated.integrationId,
          restaurantId,
          externalOrderId: validated.externalOrderId,
          internalOrderId,
          source: integration.platform,
          status: canonicalStatus,
          customer: validated.customer as any,
          items: validated.items as any,
          pricing: {
            subtotal: validated.subtotal,
            taxAmount: validated.taxAmount,
            discountAmount: validated.discountAmount,
            deliveryFee: validated.deliveryFee,
            totalAmount: validated.totalAmount,
            currency: validated.currency,
          } as any,
          delivery: {
            type: validated.deliveryType,
          } as any,
          payment: validated.payment as any,
          platformMetadata: {
            ...(validated.platformMetadata ?? {}),
            platformStatus: validated.platformStatus,
          } as any,
          receivedAt: new Date(validated.placedAt),
          acknowledgedAt: validated.confirmedAt ? new Date(validated.confirmedAt) : null,
          completedAt: validated.deliveredAt ? new Date(validated.deliveredAt) : null,
          cancelledAt: validated.cancelledAt ? new Date(validated.cancelledAt) : null,
          cancelReason: validated.cancellationReason ?? null,
        },
        include: {
          integration: {
            select: { id: true, platform: true, name: true },
          },
        },
      });

      // Create the initial order event in the same transaction,
      // using the database-generated ExternalOrder ID.
      await tx.orderEvent.create({
        data: {
          orderId: order.id,
          type: 'ORDER_RECEIVED',
          newStatus: order.status,
          payload: { source: 'api' } as any,
        },
      });

      return order;
    });
  }

  async findAll(restaurantId: string, userId: string, params?: {
    status?: string;
    integrationId?: string;
    startDate?: Date;
    endDate?: Date;
    page?: number;
    limit?: number;
  }) {
    await this.checkRestaurantPermission(restaurantId, userId, ['OWNER', 'ADMIN', 'MANAGER', 'STAFF']);

    const { status, integrationId, startDate, endDate, page = 1, limit = 20 } = params || {};
    const skip = (page - 1) * limit;

    const where: any = { restaurantId };
    if (status) where.status = status;
    if (integrationId) where.integrationId = integrationId;
    if (startDate || endDate) {
      where.placedAt = {};
      if (startDate) where.placedAt.gte = startDate;
      if (endDate) where.placedAt.lte = endDate;
    }

    const [orders, total] = await Promise.all([
      this.prisma.externalOrder.findMany({
        where,
        include: {
          integration: {
            select: { id: true, platform: true, name: true },
          },
          events: {
            orderBy: { createdAt: 'desc' },
            take: 5,
          },
        },
        orderBy: { placedAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.externalOrder.count({ where }),
    ]);

    return {
      data: orders,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findById(orderId: string, userId: string) {
    const order = await this.prisma.externalOrder.findUnique({
      where: { id: orderId },
      include: {
        integration: {
          select: { id: true, platform: true, name: true, restaurantId: true },
        },
        events: {
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!order) {
      throw new NotFoundException('Order not found');
    }

    await this.checkRestaurantPermission(order.integration.restaurantId, userId, ['OWNER', 'ADMIN', 'MANAGER', 'STAFF']);

    return order;
  }

  async findByInternalId(internalOrderId: string, userId: string) {
    const order = await this.prisma.externalOrder.findUnique({
      where: { internalOrderId },
      include: {
        integration: {
          select: { id: true, platform: true, name: true, restaurantId: true },
        },
        events: {
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!order) {
      throw new NotFoundException('Order not found');
    }

    await this.checkRestaurantPermission(order.integration.restaurantId, userId, ['OWNER', 'ADMIN', 'MANAGER', 'STAFF']);

    return order;
  }

  async updateStatus(orderId: string, userId: string, data: UpdateOrderStatusDto) {
    const order = await this.findById(orderId, userId);
    await this.checkRestaurantPermission(order.integration.restaurantId, userId, ['OWNER', 'ADMIN', 'MANAGER']);

    const validated = updateOrderStatusSchema.parse(data);
    const previousStatus = order.status;

    const updateData: any = { status: validated.status };
    if (validated.platformStatus) updateData.platformStatus = validated.platformStatus;
    if (validated.cancellationReason) updateData.cancellationReason = validated.cancellationReason;

    // Set timestamp fields based on status
    const now = new Date();
    switch (validated.status) {
      case 'CONFIRMED':
        updateData.confirmedAt = now;
        break;
      case 'READY':
        updateData.readyAt = now;
        break;
      case 'DELIVERED':
        updateData.deliveredAt = now;
        break;
      case 'CANCELLED':
        updateData.cancelledAt = now;
        break;
    }

    const updatedOrder = await this.prisma.externalOrder.update({
      where: { id: orderId },
      data: updateData,
      include: {
        integration: {
          select: { id: true, platform: true, name: true },
        },
      },
    });

    // Create order event
    await this.prisma.orderEvent.create({
      data: {
        orderId,
        eventType: 'STATUS_CHANGED',
        previousStatus,
        newStatus: validated.status,
        payload: { platformStatus: validated.platformStatus, cancellationReason: validated.cancellationReason } as any,
      },
    });

    return updatedOrder;
  }

  async getOrderEvents(orderId: string, userId: string) {
    const order = await this.findById(orderId, userId);
    return order.events;
  }

  async getOrderStats(restaurantId: string, userId: string, startDate?: Date, endDate?: Date) {
    await this.checkRestaurantPermission(restaurantId, userId, ['OWNER', 'ADMIN', 'MANAGER']);

    const where: any = { restaurantId };
    if (startDate || endDate) {
      where.placedAt = {};
      if (startDate) where.placedAt.gte = startDate;
      if (endDate) where.placedAt.lte = endDate;
    }

    const [
      totalOrders,
      ordersByStatus,
      totalRevenue,
      ordersByPlatform,
    ] = await Promise.all([
      this.prisma.externalOrder.count({ where }),
      this.prisma.externalOrder.groupBy({
        by: ['status'],
        where,
        _count: { id: true },
      }),
      this.prisma.externalOrder.aggregate({
        where,
        _sum: { totalAmount: true },
      }),
      this.prisma.externalOrder.groupBy({
        by: ['integrationId'],
        where,
        _count: { id: true },
        _sum: { totalAmount: true },
      }),
    ]);

    // Get platform names for ordersByPlatform
    const integrationIds = ordersByPlatform.map((o) => o.integrationId);
    const integrations = await this.prisma.integration.findMany({
      where: { id: { in: integrationIds } },
      select: { id: true, platform: true, name: true },
    });

    const platformMap = new Map(integrations.map((i) => [i.id, { platform: i.platform, name: i.name }]));

    return {
      totalOrders,
      ordersByStatus: ordersByStatus.map((o) => ({ status: o.status, count: o._count.id })),
      totalRevenue: totalRevenue._sum.totalAmount || 0,
      ordersByPlatform: ordersByPlatform.map((o) => ({
        integrationId: o.integrationId,
        platform: platformMap.get(o.integrationId)?.platform || 'unknown',
        name: platformMap.get(o.integrationId)?.name || 'unknown',
        count: o._count.id,
        revenue: o._sum.totalAmount || 0,
      })),
    };
  }

  private async checkRestaurantPermission(restaurantId: string, userId: string, allowedRoles: string[]) {
    const membership = await this.prisma.restaurantMember.findUnique({
      where: { userId_restaurantId: { userId, restaurantId } },
    });

    if (!membership || !allowedRoles.includes(membership.role)) {
      throw new ForbiddenException('Insufficient permissions');
    }
  }
}