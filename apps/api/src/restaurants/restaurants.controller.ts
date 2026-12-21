import { Controller, Get, Post, Patch, Delete, Body, Param, Query, Req, UseGuards, HttpCode, HttpStatus } from '@nestjs/common';
import { RestaurantsService } from './restaurants.service.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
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

const addMemberSchema = z.object({
  email: z.string().email(),
  role: z.enum(['ADMIN', 'MANAGER', 'STAFF']),
});

const updateMemberRoleSchema = z.object({
  role: z.enum(['ADMIN', 'MANAGER', 'STAFF']),
});

type CreateRestaurantDto = z.infer<typeof createRestaurantSchema>;
type UpdateRestaurantDto = z.infer<typeof updateRestaurantSchema>;
type AddMemberDto = z.infer<typeof addMemberSchema>;
type UpdateMemberRoleDto = z.infer<typeof updateMemberRoleSchema>;

@Controller('restaurants')
@UseGuards(JwtAuthGuard)
export class RestaurantsController {
  constructor(private readonly restaurantsService: RestaurantsService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(@Req() req: { user: { id: string } }, @Body() body: CreateRestaurantDto) {
    const validated = createRestaurantSchema.parse(body);
    return this.restaurantsService.create(req.user.id, validated);
  }

  @Get()
  @HttpCode(HttpStatus.OK)
  async findAll(@Req() req: { user: { id: string } }) {
    return this.restaurantsService.findAll(req.user.id);
  }

  @Get(':id')
  @HttpCode(HttpStatus.OK)
  async findById(@Req() req: { user: { id: string } }, @Param('id') id: string) {
    return this.restaurantsService.findById(id, req.user.id);
  }

  @Patch(':id')
  @HttpCode(HttpStatus.OK)
  async update(@Req() req: { user: { id: string } }, @Param('id') id: string, @Body() body: UpdateRestaurantDto) {
    const validated = updateRestaurantSchema.parse(body);
    return this.restaurantsService.update(id, req.user.id, validated);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  async delete(@Req() req: { user: { id: string } }, @Param('id') id: string) {
    return this.restaurantsService.delete(id, req.user.id);
  }

  @Get(':id/members')
  @HttpCode(HttpStatus.OK)
  async getMembers(@Req() req: { user: { id: string } }, @Param('id') id: string) {
    return this.restaurantsService.getMembers(id, req.user.id);
  }

  @Post(':id/members')
  @HttpCode(HttpStatus.CREATED)
  async addMember(@Req() req: { user: { id: string } }, @Param('id') id: string, @Body() body: AddMemberDto) {
    const validated = addMemberSchema.parse(body);
    return this.restaurantsService.addMember(id, req.user.id, validated.email, validated.role);
  }

  @Delete(':id/members/:memberId')
  @HttpCode(HttpStatus.OK)
  async removeMember(@Req() req: { user: { id: string } }, @Param('id') id: string, @Param('memberId') memberId: string) {
    return this.restaurantsService.removeMember(id, req.user.id, memberId);
  }

  @Patch(':id/members/:memberId')
  @HttpCode(HttpStatus.OK)
  async updateMemberRole(
    @Req() req: { user: { id: string } },
    @Param('id') id: string,
    @Param('memberId') memberId: string,
    @Body() body: UpdateMemberRoleDto,
  ) {
    const validated = updateMemberRoleSchema.parse(body);
    return this.restaurantsService.updateMemberRole(id, req.user.id, memberId, validated.role);
  }
}