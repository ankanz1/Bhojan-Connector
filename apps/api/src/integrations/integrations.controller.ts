import { Controller, Get, Post, Patch, Delete, Body, Param, Req, UseGuards, HttpCode, HttpStatus } from '@nestjs/common';
import { IntegrationsService } from './integrations.service.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { z } from 'zod';

const createIntegrationSchema = z.object({
  platform: z.enum([
    'ZOMATO',
    'SWIGGY',
    'UBEREATS',
    'DOORDASH',
    'GRUBHUB',
    'TALABAT',
    'DELIVEROO',
    'CUSTOM',
  ]),
  externalId: z.string().min(1).max(255),
  name: z.string().min(1).max(255),
  config: z.record(z.string(), z.any()).optional(),
});

const updateIntegrationSchema = createIntegrationSchema.partial();

const setCredentialsSchema = z.object({
  credentials: z.record(z.string(), z.any()),
});

type CreateIntegrationDto = z.infer<typeof createIntegrationSchema>;
type UpdateIntegrationDto = z.infer<typeof updateIntegrationSchema>;
type SetCredentialsDto = z.infer<typeof setCredentialsSchema>;

@Controller('restaurants/:restaurantId/integrations')
@UseGuards(JwtAuthGuard)
export class IntegrationsController {
  constructor(private readonly integrationsService: IntegrationsService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(
    @Req() req: { user: { id: string } },
    @Param('restaurantId') restaurantId: string,
    @Body() body: CreateIntegrationDto,
  ) {
    const validated = createIntegrationSchema.parse(body);
    return this.integrationsService.create(restaurantId, req.user.id, validated);
  }

  @Get()
  @HttpCode(HttpStatus.OK)
  async findAll(
    @Req() req: { user: { id: string } },
    @Param('restaurantId') restaurantId: string,
  ) {
    return this.integrationsService.findAll(restaurantId, req.user.id);
  }

  @Get(':id')
  @HttpCode(HttpStatus.OK)
  async findById(
    @Req() req: { user: { id: string } },
    @Param('restaurantId') restaurantId: string,
    @Param('id') id: string,
  ) {
    return this.integrationsService.findById(restaurantId, id, req.user.id);
  }

  @Patch(':id')
  @HttpCode(HttpStatus.OK)
  async update(
    @Req() req: { user: { id: string } },
    @Param('restaurantId') restaurantId: string,
    @Param('id') id: string,
    @Body() body: UpdateIntegrationDto,
  ) {
    const validated = updateIntegrationSchema.parse(body);
    return this.integrationsService.update(restaurantId, id, req.user.id, validated);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  async delete(
    @Req() req: { user: { id: string } },
    @Param('restaurantId') restaurantId: string,
    @Param('id') id: string,
  ) {
    return this.integrationsService.delete(restaurantId, id, req.user.id);
  }

  @Post(':id/credentials')
  @HttpCode(HttpStatus.OK)
  async setCredentials(
    @Req() req: { user: { id: string } },
    @Param('restaurantId') restaurantId: string,
    @Param('id') id: string,
    @Body() body: SetCredentialsDto,
  ) {
    const validated = setCredentialsSchema.parse(body);
    return this.integrationsService.setCredentials(restaurantId, id, req.user.id, validated);
  }

  @Get(':id/credentials')
  @HttpCode(HttpStatus.OK)
  async getCredentials(
    @Req() req: { user: { id: string } },
    @Param('restaurantId') restaurantId: string,
    @Param('id') id: string,
  ) {
    return this.integrationsService.getCredentials(restaurantId, id, req.user.id);
  }

  @Post(':id/test-connection')
  @HttpCode(HttpStatus.OK)
  async testConnection(
    @Req() req: { user: { id: string } },
    @Param('restaurantId') restaurantId: string,
    @Param('id') id: string,
  ) {
    return this.integrationsService.testConnection(restaurantId, id, req.user.id);
  }
}