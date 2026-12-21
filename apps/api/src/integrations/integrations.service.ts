import { Injectable, NotFoundException, ConflictException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { EncryptionService } from '../common/crypto/encryption.service.js';
import { z } from 'zod';

const createIntegrationSchema = z.object({
  platform: z.string().min(1).max(50),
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

@Injectable()
export class IntegrationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly encryptionService: EncryptionService,
  ) {}

  async create(restaurantId: string, userId: string, data: CreateIntegrationDto) {
    await this.checkRestaurantPermission(restaurantId, userId, ['OWNER', 'ADMIN']);

    const validated = createIntegrationSchema.parse(data);

    const existing = await this.prisma.integration.findFirst({
      where: { restaurantId, platform: validated.platform },
    });

    if (existing) {
      throw new ConflictException(`Integration for platform ${validated.platform} already exists`);
    }

    return this.prisma.integration.create({
      data: {
        ...validated,
        restaurantId,
      },
    });
  }

  async findAll(restaurantId: string, userId: string) {
    await this.checkRestaurantPermission(restaurantId, userId, ['OWNER', 'ADMIN', 'MANAGER', 'STAFF']);

    return this.prisma.integration.findMany({
      where: { restaurantId },
      include: {
        credentials: {
          select: { id: true, createdAt: true, updatedAt: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findById(integrationId: string, userId: string) {
    const integration = await this.prisma.integration.findUnique({
      where: { id: integrationId },
      include: {
        restaurant: {
          select: { id: true },
        },
      },
    });

    if (!integration) {
      throw new NotFoundException('Integration not found');
    }

    await this.checkRestaurantPermission(integration.restaurantId, userId, ['OWNER', 'ADMIN', 'MANAGER', 'STAFF']);

    return integration;
  }

  async update(integrationId: string, userId: string, data: UpdateIntegrationDto) {
    const integration = await this.findById(integrationId, userId);
    await this.checkRestaurantPermission(integration.restaurantId, userId, ['OWNER', 'ADMIN']);

    const validated = updateIntegrationSchema.parse(data);

    if (validated.platform && validated.platform !== integration.platform) {
      const existing = await this.prisma.integration.findFirst({
        where: { restaurantId: integration.restaurantId, platform: validated.platform },
      });

      if (existing) {
        throw new ConflictException(`Integration for platform ${validated.platform} already exists`);
      }
    }

    return this.prisma.integration.update({
      where: { id: integrationId },
      data: validated,
    });
  }

  async delete(integrationId: string, userId: string) {
    const integration = await this.findById(integrationId, userId);
    await this.checkRestaurantPermission(integration.restaurantId, userId, ['OWNER', 'ADMIN']);

    await this.prisma.integration.delete({ where: { id: integrationId } });

    return { message: 'Integration deleted successfully' };
  }

  async setCredentials(integrationId: string, userId: string, data: SetCredentialsDto) {
    const integration = await this.findById(integrationId, userId);
    await this.checkRestaurantPermission(integration.restaurantId, userId, ['OWNER', 'ADMIN']);

    const validated = setCredentialsSchema.parse(data);

    const { encryptedData, iv } = await this.encryptionService.encryptCredentials(validated.credentials);

    await this.prisma.integrationCredential.upsert({
      where: { integrationId },
      create: {
        integrationId,
        encryptedData,
        iv,
      },
      update: {
        encryptedData,
        iv,
      },
    });

    return { message: 'Credentials saved successfully' };
  }

  async getCredentials(integrationId: string, userId: string) {
    const integration = await this.findById(integrationId, userId);
    await this.checkRestaurantPermission(integration.restaurantId, userId, ['OWNER', 'ADMIN']);

    const credentials = await this.prisma.integrationCredential.findUnique({
      where: { integrationId },
    });

    if (!credentials) {
      return null;
    }

    const decrypted = await this.encryptionService.decryptCredentials(credentials.encryptedData, credentials.iv);
    return decrypted;
  }

  async testConnection(integrationId: string, userId: string) {
    // Placeholder for platform-specific connection testing
    // This would be implemented with actual platform SDKs
    const credentials = await this.getCredentials(integrationId, userId);
    if (!credentials) {
      throw new ConflictException('No credentials configured');
    }

    return {
      success: true,
      message: 'Connection test endpoint - implement platform-specific logic',
      platform: (await this.findById(integrationId, userId)).platform,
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