import {
  Injectable,
  NotFoundException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { EncryptionService } from '../common/crypto/encryption.service.js';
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
      where: {
        restaurantId,
        platform: validated.platform,
        platformId: validated.externalId,
      },
    });

    if (existing) {
      throw new ConflictException(
        `Integration for platform ${validated.platform} and external ID ${validated.externalId} already exists`,
      );
    }

    return this.prisma.integration.create({
      data: {
        restaurantId,
        platform: validated.platform,
        platformId: validated.externalId,
        name: validated.name,
        ...(validated.config !== undefined ? { config: validated.config } : {}),
      },
    });
  }

  async findAll(restaurantId: string, userId: string) {
    await this.checkRestaurantPermission(restaurantId, userId, [
      'OWNER',
      'ADMIN',
      'MANAGER',
      'STAFF',
    ]);

    return this.prisma.integration.findMany({
      where: { restaurantId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findById(
    restaurantId: string,
    integrationId: string,
    userId: string,
  ) {
    const integration = await this.prisma.integration.findUnique({
      where: { id: integrationId },
    });

    if (!integration || integration.restaurantId !== restaurantId) {
      throw new NotFoundException('Integration not found');
    }

    await this.checkRestaurantPermission(restaurantId, userId, [
      'OWNER',
      'ADMIN',
      'MANAGER',
      'STAFF',
    ]);

    return integration;
  }

  async update(
    restaurantId: string,
    integrationId: string,
    userId: string,
    data: UpdateIntegrationDto,
  ) {
    const integration = await this.findById(restaurantId, integrationId, userId);

    await this.checkRestaurantPermission(restaurantId, userId, ['OWNER', 'ADMIN']);

    const validated = updateIntegrationSchema.parse(data);

    const platform = validated.platform ?? integration.platform;
    const platformId = validated.externalId ?? integration.platformId;

    if (validated.platform !== undefined || validated.externalId !== undefined) {
      const existing = await this.prisma.integration.findFirst({
        where: {
          restaurantId,
          platform,
          platformId,
        },
      });

      if (existing && existing.id !== integrationId) {
        throw new ConflictException('An integration with this platform and external ID already exists');
      }
    }

    const updateData: Record<string, unknown> = {};

    if (validated.platform !== undefined) updateData.platform = validated.platform;
    if (validated.externalId !== undefined) updateData.platformId = validated.externalId;
    if (validated.name !== undefined) updateData.name = validated.name;
    if (validated.config !== undefined) updateData.config = validated.config;

    return this.prisma.integration.update({
      where: { id: integrationId },
      data: updateData,
    });
  }

  async delete(restaurantId: string, integrationId: string, userId: string) {
    await this.findById(restaurantId, integrationId, userId);
    await this.checkRestaurantPermission(restaurantId, userId, ['OWNER', 'ADMIN']);

    await this.prisma.integration.delete({
      where: { id: integrationId },
    });

    return { message: 'Integration deleted successfully' };
  }

  async setCredentials(
    restaurantId: string,
    integrationId: string,
    userId: string,
    data: SetCredentialsDto,
  ) {
    await this.findById(restaurantId, integrationId, userId);
    await this.checkRestaurantPermission(restaurantId, userId, ['OWNER', 'ADMIN']);

    const validated = setCredentialsSchema.parse(data);

    const { encryptedData, iv, authTag } =
      await this.encryptionService.encryptCredentials(validated.credentials);

    await this.prisma.integrationCredential.upsert({
      where: { integrationId },
      create: {
        integrationId,
        encryptedData,
        iv,
        authTag,
      },
      update: {
        encryptedData,
        iv,
        authTag,
      },
    });

    return { message: 'Credentials saved successfully' };
  }

  async getCredentials(
    restaurantId: string,
    integrationId: string,
    userId: string,
  ) {
    await this.findById(restaurantId, integrationId, userId);
    await this.checkRestaurantPermission(restaurantId, userId, ['OWNER', 'ADMIN']);

    const credentials = await this.prisma.integrationCredential.findUnique({
      where: { integrationId },
    });

    if (!credentials) return null;

    return this.encryptionService.decryptCredentials(
      credentials.encryptedData,
      credentials.iv,
      credentials.authTag,
    );
  }

  async testConnection(
    restaurantId: string,
    integrationId: string,
    userId: string,
  ) {
    const integration = await this.findById(restaurantId, integrationId, userId);
    await this.checkRestaurantPermission(restaurantId, userId, ['OWNER', 'ADMIN']);

    const credentials = await this.getCredentials(restaurantId, integrationId, userId);

    if (!credentials) {
      throw new ConflictException('No credentials configured');
    }

    return {
      success: false,
      message: 'Connection testing is not implemented for this platform yet',
      platform: integration.platform,
    };
  }

  private async checkRestaurantPermission(
    restaurantId: string,
    userId: string,
    allowedRoles: string[],
  ) {
    const membership = await this.prisma.restaurantMember.findUnique({
      where: { userId_restaurantId: { userId, restaurantId } },
    });

    if (!membership || !allowedRoles.includes(membership.role)) {
      throw new ForbiddenException('Insufficient permissions');
    }
  }
}
