import { Controller, Get, Post, Patch, Delete, Param, Body, Query, Req, UseGuards, HttpCode, HttpStatus, Headers, BadRequestException } from '@nestjs/common';
import { WebhooksService, WebhookEvent } from './webhooks.service.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { Public } from '../common/decorators/public.decorator.js';
import { z } from 'zod';
import type { Request } from 'express';
import type { RawBodyRequest } from '@nestjs/common';

type WebhookPayload = any;

const createEndpointSchema = z.object({
  url: z.string().url(),
  secret: z.string().min(16).max(256),
  events: z.array(z.nativeEnum(WebhookEvent)).min(1),
  restaurantId: z.string().uuid(),
  integrationId: z.string().uuid().optional(),
  timeoutMs: z.number().int().min(1000).max(60000).optional(),
  maxRetries: z.number().int().min(0).max(10).optional(),
});

const updateEndpointSchema = createEndpointSchema.partial();

const incomingWebhookSchema = z.object({
  eventType: z.nativeEnum(WebhookEvent),
  timestamp: z.string().datetime(),
  data: z.unknown(),
});

type CreateEndpointDto = z.infer<typeof createEndpointSchema>;
type UpdateEndpointDto = z.infer<typeof updateEndpointSchema>;
type IncomingWebhookDto = z.infer<typeof incomingWebhookSchema>;

@Controller('webhooks')
export class WebhooksController {
  constructor(private readonly webhooksService: WebhooksService) {}

  // Authenticated endpoints for managing webhooks
  @Post('endpoints')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.CREATED)
  async createEndpoint(
    @Req() req: { user: { id: string } },
    @Body() body: CreateEndpointDto,
  ) {
    const validated = createEndpointSchema.parse(body);
    return this.webhooksService.createEndpoint(req.user.id, validated);
  }

  @Get('endpoints')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async findAllEndpoints(
    @Req() req: { user: { id: string } },
    @Query('restaurantId') restaurantId?: string,
    @Query('integrationId') integrationId?: string,
  ) {
    return this.webhooksService.findAllEndpoints(req.user.id, { restaurantId, integrationId });
  }

  @Get('endpoints/:id')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async findEndpointById(
    @Req() req: { user: { id: string } },
    @Param('id') id: string,
  ) {
    return this.webhooksService.findEndpointById(id, req.user.id);
  }

  @Patch('endpoints/:id')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async updateEndpoint(
    @Req() req: { user: { id: string } },
    @Param('id') id: string,
    @Body() body: UpdateEndpointDto,
  ) {
    const validated = updateEndpointSchema.parse(body);
    return this.webhooksService.updateEndpoint(id, req.user.id, validated);
  }

  @Delete('endpoints/:id')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async deleteEndpoint(
    @Req() req: { user: { id: string } },
    @Param('id') id: string,
  ) {
    return this.webhooksService.deleteEndpoint(id, req.user.id);
  }

  @Get('endpoints/:id/stats')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async getDeliveryStats(
    @Req() req: { user: { id: string } },
    @Param('id') id: string,
  ) {
    return this.webhooksService.getDeliveryStats(id, req.user.id);
  }

  @Post('endpoints/retry-failed')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async retryFailedDeliveries(
    @Req() req: { user: { id: string } },
    @Query('limit') limit?: string,
  ) {
    const parsedLimit = limit === undefined ? 100 : Number(limit);

    if (
      !Number.isInteger(parsedLimit) ||
      parsedLimit < 1 ||
      parsedLimit > 100
    ) {
      throw new BadRequestException(
        'Limit must be an integer between 1 and 100',
      );
    }

    return this.webhooksService.retryFailedDeliveries(
      req.user.id,
      parsedLimit,
    );
  }

  // Public endpoint for receiving webhooks (no authentication, verified by signature)
  @Post('endpoints/:id/receive')
  @Public()
  @HttpCode(HttpStatus.OK)
  async receiveWebhook(
    @Req() req: RawBodyRequest<Request>,
    @Param('id') id: string,
    @Headers('x-webhook-signature') signature: string,
  ) {
    const rawBody = req.rawBody?.toString() || '';
    const validated = incomingWebhookSchema.parse(JSON.parse(rawBody || '{}'));

    return this.webhooksService.processIncomingWebhook(id, validated, signature, rawBody);
  }
}