import { Injectable, NotFoundException, ConflictException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { z } from 'zod';

const createRestaurantSchema = z.object({
  name: z.string().min(1).max(255),
  slug: z.string().min(1).max(100).regex(/^[a-z0-9-]+$/),
  address: z.string().max(500).optional(),
  phone: z.string().max(50).optional(),
  email: z.string().email().optional(),
  timezone: z.string().default('UTC'),
});

const updateRestaurantSchema = createRestaurantSchema.partial();

type CreateRestaurantDto = z.infer<typeof createRestaurantSchema>;
type UpdateRestaurantDto = z.infer<typeof updateRestaurantSchema>;

@Injectable()
export class RestaurantsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(userId: string, data: CreateRestaurantDto) {
    const validated = createRestaurantSchema.parse(data);

    const existingSlug = await this.prisma.restaurant.findUnique({ where: { slug: validated.slug } });
    if (existingSlug) {
      throw new ConflictException('Restaurant slug already exists');
    }

    const restaurant = await this.prisma.createRestaurantWithOwner(
      validated,
      userId,
    );

    return {
      ...restaurant,
      role: 'OWNER',
    };
  }

  async findAll(userId: string) {
    const memberships = await this.prisma.restaurantMember.findMany({
      where: { userId },
    });

    const restaurants = await Promise.all(
      memberships.map(async (membership) => {
        const restaurant = await this.prisma.restaurant.findUnique({
          where: { id: membership.restaurantId },
          select: {
            id: true,
            name: true,
            slug: true,
            address: true,
            phone: true,
            email: true,
            timezone: true,
            isActive: true,
            createdAt: true,
            updatedAt: true,
          },
        });

        return restaurant
          ? { ...restaurant, role: membership.role }
          : null;
      }),
    );

    return restaurants.filter((restaurant) => restaurant !== null);
  }

  async findById(restaurantId: string, userId: string) {
    const membership = await this.prisma.restaurantMember.findUnique({
      where: {
        userId_restaurantId: { userId, restaurantId },
      },
    });

    if (!membership) {
      throw new NotFoundException('Restaurant not found or access denied');
    }

    const restaurant = await this.prisma.restaurant.findUnique({
      where: { id: restaurantId },
    });

    if (!restaurant) {
      throw new NotFoundException('Restaurant not found');
    }

    return {
      ...restaurant,
      role: membership.role,
    };
  }

  async update(restaurantId: string, userId: string, data: UpdateRestaurantDto) {
    await this.checkPermission(restaurantId, userId, ['OWNER', 'ADMIN']);

    const validated = updateRestaurantSchema.parse(data);

    if (validated.slug) {
      const existingSlug = await this.prisma.restaurant.findUnique({ where: { slug: validated.slug } });
      if (existingSlug && existingSlug.id !== restaurantId) {
        throw new ConflictException('Restaurant slug already exists');
      }
    }

    return this.prisma.restaurant.update({
      where: { id: restaurantId },
      data: validated,
    });
  }

  async delete(restaurantId: string, userId: string) {
    await this.checkPermission(restaurantId, userId, ['OWNER']);

    await this.prisma.restaurant.delete({ where: { id: restaurantId } });

    return { message: 'Restaurant deleted successfully' };
  }

  async addMember(restaurantId: string, userId: string, email: string, role: string) {
    await this.checkPermission(restaurantId, userId, ['OWNER', 'ADMIN']);

    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) {
      throw new NotFoundException('User not found');
    }

    const existingMember = await this.prisma.restaurantMember.findUnique({
      where: { userId_restaurantId: { userId: user.id, restaurantId } },
    });

    if (existingMember) {
      throw new ConflictException('User is already a member of this restaurant');
    }

    const membership = await this.prisma.restaurantMember.create({
      data: {
        userId: user.id,
        restaurantId,
        role,
      },
      include: {
        user: {
          select: { id: true, email: true, firstName: true, lastName: true },
        },
      },
    });

    return membership;
  }

  async removeMember(restaurantId: string, userId: string, memberId: string) {
    await this.checkPermission(restaurantId, userId, ['OWNER', 'ADMIN']);

    const membership = await this.prisma.restaurantMember.findUnique({
      where: { userId_restaurantId: { userId: memberId, restaurantId } },
    });

    if (!membership) {
      throw new NotFoundException('Member not found');
    }

    if (membership.role === 'OWNER') {
      throw new ForbiddenException('Cannot remove the owner');
    }

    await this.prisma.restaurantMember.delete({
      where: { userId_restaurantId: { userId: memberId, restaurantId } },
    });

    return { message: 'Member removed successfully' };
  }

  async updateMemberRole(restaurantId: string, userId: string, memberId: string, role: string) {
    await this.checkPermission(restaurantId, userId, ['OWNER']);

    const membership = await this.prisma.restaurantMember.findUnique({
      where: { userId_restaurantId: { userId: memberId, restaurantId } },
    });

    if (!membership) {
      throw new NotFoundException('Member not found');
    }

    if (membership.role === 'OWNER') {
      throw new ForbiddenException('Cannot change owner role');
    }

    return this.prisma.restaurantMember.update({
      where: { userId_restaurantId: { userId: memberId, restaurantId } },
      data: { role },
      include: {
        user: {
          select: { id: true, email: true, firstName: true, lastName: true },
        },
      },
    });
  }

  async getMembers(restaurantId: string, userId: string) {
    await this.checkPermission(restaurantId, userId, ['OWNER', 'ADMIN', 'MANAGER']);

    return this.prisma.restaurantMember.findMany({
      where: { restaurantId },
      include: {
        user: {
          select: { id: true, email: true, firstName: true, lastName: true },
        },
      },
      orderBy: { createdAt: 'asc' },
    });
  }

  private async checkPermission(restaurantId: string, userId: string, allowedRoles: string[]) {
    const membership = await this.prisma.restaurantMember.findUnique({
      where: { userId_restaurantId: { userId, restaurantId } },
    });

    if (!membership || !allowedRoles.includes(membership.role)) {
      throw new ForbiddenException('Insufficient permissions');
    }
  }
}
