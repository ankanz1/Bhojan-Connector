import { Controller, Get, Post, Patch, Param, Query, Req, UseGuards, HttpCode, HttpStatus, Body } from '@nestjs/common';
import { OrdersService, CreateOrderDto, UpdateOrderStatusDto } from './orders.service.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { z } from 'zod';

const createOrderSchema = z.object({
  externalOrderId: z.string().min(1),
  integrationId: z.string().uuid(),
  customer: z.object({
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
  }),
  items: z.array(z.object({
    externalItemId: z.string(),
    name: z.string(),
    quantity: z.number().int().positive(),
    unitPrice: z.number().int().nonnegative(),
    totalPrice: z.number().int().nonnegative(),
    modifiers: z.array(z.object({
      externalModifierId: z.string(),
      name: z.string(),
      quantity: z.number().int().positive(),
      unitPrice: z.number().int().nonnegative(),
      totalPrice: z.number().int().nonnegative(),
    })).optional(),
    notes: z.string().optional(),
  })).min(1),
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
  payment: z.object({
    status: z.enum(['PENDING', 'PAID', 'FAILED', 'REFUNDED']),
    method: z.string().optional(),
    transactionId: z.string().optional(),
    amount: z.number().int().nonnegative(),
    paidAt: z.string().datetime().optional(),
  }),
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

const updateOrderStatusSchema = z.object({
  status: z.enum(['PLACED', 'CONFIRMED', 'PREPARING', 'READY', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED']),
  platformStatus: z.string().optional(),
  cancellationReason: z.string().optional(),
});

const querySchema = z.object({
  status: z.string().optional(),
  integrationId: z.string().uuid().optional(),
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
});

type CreateOrderBody = z.infer<typeof createOrderSchema>;
type UpdateOrderStatusBody = z.infer<typeof updateOrderStatusSchema>;
type QueryParams = z.infer<typeof querySchema>;

@Controller('restaurants/:restaurantId/orders')
@UseGuards(JwtAuthGuard)
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(
    @Req() req: { user: { id: string } },
    @Param('restaurantId') restaurantId: string,
    @Body() body: CreateOrderBody,
  ) {
    const validated = createOrderSchema.parse(body);
    return this.ordersService.create(restaurantId, req.user.id, validated);
  }

  @Get()
  @HttpCode(HttpStatus.OK)
  async findAll(
    @Req() req: { user: { id: string } },
    @Param('restaurantId') restaurantId: string,
    @Query() query: QueryParams,
  ) {
    const validated = querySchema.parse(query);
    return this.ordersService.findAll(restaurantId, req.user.id, {
      status: validated.status,
      integrationId: validated.integrationId,
      startDate: validated.startDate ? new Date(validated.startDate) : undefined,
      endDate: validated.endDate ? new Date(validated.endDate) : undefined,
      page: validated.page,
      limit: validated.limit,
    });
  }

  @Get('stats')
  @HttpCode(HttpStatus.OK)
  async getStats(
    @Req() req: { user: { id: string } },
    @Param('restaurantId') restaurantId: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.ordersService.getOrderStats(
      restaurantId,
      req.user.id,
      startDate ? new Date(startDate) : undefined,
      endDate ? new Date(endDate) : undefined,
    );
  }

  @Get('internal/:internalOrderId')
  @HttpCode(HttpStatus.OK)
  async findByInternalId(
    @Req() req: { user: { id: string } },
    @Param('restaurantId') restaurantId: string,
    @Param('internalOrderId') internalOrderId: string,
  ) {
    return this.ordersService.findByInternalId(internalOrderId, req.user.id);
  }

  @Get(':id')
  @HttpCode(HttpStatus.OK)
  async findById(
    @Req() req: { user: { id: string } },
    @Param('restaurantId') restaurantId: string,
    @Param('id') id: string,
  ) {
    return this.ordersService.findById(id, req.user.id);
  }

  @Get(':id/events')
  @HttpCode(HttpStatus.OK)
  async getEvents(
    @Req() req: { user: { id: string } },
    @Param('restaurantId') restaurantId: string,
    @Param('id') id: string,
  ) {
    return this.ordersService.getOrderEvents(id, req.user.id);
  }

  @Patch(':id/status')
  @HttpCode(HttpStatus.OK)
  async updateStatus(
    @Req() req: { user: { id: string } },
    @Param('restaurantId') restaurantId: string,
    @Param('id') id: string,
    @Body() body: UpdateOrderStatusBody,
  ) {
    const validated = updateOrderStatusSchema.parse(body);
    return this.ordersService.updateStatus(id, req.user.id, validated);
  }
}