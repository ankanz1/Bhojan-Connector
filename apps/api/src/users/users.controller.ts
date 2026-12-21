import { Controller, Get, Patch, Body, Req, UseGuards, HttpCode, HttpStatus } from '@nestjs/common';
import { UsersService } from './users.service.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { z } from 'zod';

const updateProfileSchema = z.object({
  firstName: z.string().max(100).optional(),
  lastName: z.string().max(100).optional(),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8).max(128),
});

type UpdateProfileDto = z.infer<typeof updateProfileSchema>;
type ChangePasswordDto = z.infer<typeof changePasswordSchema>;

@Controller('users')
@UseGuards(JwtAuthGuard)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('me')
  @HttpCode(HttpStatus.OK)
  async getProfile(@Req() req: { user: { id: string } }) {
    return this.usersService.findById(req.user.id);
  }

  @Patch('me')
  @HttpCode(HttpStatus.OK)
  async updateProfile(@Req() req: { user: { id: string } }, @Body() body: UpdateProfileDto) {
    const validated = updateProfileSchema.parse(body);
    return this.usersService.updateProfile(req.user.id, validated);
  }

  @Patch('me/password')
  @HttpCode(HttpStatus.OK)
  async changePassword(@Req() req: { user: { id: string } }, @Body() body: ChangePasswordDto) {
    const validated = changePasswordSchema.parse(body);
    return this.usersService.changePassword(req.user.id, validated.currentPassword, validated.newPassword);
  }

  @Get('me/restaurants')
  @HttpCode(HttpStatus.OK)
  async getMyRestaurants(@Req() req: { user: { id: string } }) {
    return this.usersService.getUserRestaurants(req.user.id);
  }
}