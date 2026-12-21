import { Controller, Post, Body, HttpCode, HttpStatus, Get, Req, UseGuards } from '@nestjs/common';
import { AuthService, Tokens } from './auth.service.js';
import { JwtAuthGuard } from './guards/jwt-auth.guard.js';
import { Public } from '../common/decorators/public.decorator.js';
import { z } from 'zod';

const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(128),
  firstName: z.string().max(100).optional(),
  lastName: z.string().max(100).optional(),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const refreshSchema = z.object({
  refreshToken: z.string().min(1),
});

type RegisterDto = z.infer<typeof registerSchema>;
type LoginDto = z.infer<typeof loginSchema>;
type RefreshDto = z.infer<typeof refreshSchema>;

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  @Public()
  @HttpCode(HttpStatus.CREATED)
  async register(@Body() body: RegisterDto): Promise<Tokens> {
    const validated = registerSchema.parse(body);
    return this.authService.register(validated.email, validated.password, validated.firstName, validated.lastName);
  }

  @Post('login')
  @Public()
  @HttpCode(HttpStatus.OK)
  async login(@Body() body: LoginDto): Promise<Tokens> {
    const validated = loginSchema.parse(body);
    return this.authService.login(validated.email, validated.password);
  }

  @Post('refresh')
  @Public()
  @HttpCode(HttpStatus.OK)
  async refresh(@Body() body: RefreshDto, @Req() req: { user?: { id: string } }): Promise<Tokens> {
    const validated = refreshSchema.parse(body);
    // We need to extract user ID from the refresh token
    // For now, we'll use a simple approach - in production, you'd decode the token
    // This is a placeholder - the actual implementation would validate the refresh token
    // and extract the user ID from it
    return this.authService.refreshTokens('', validated.refreshToken);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async me(@Req() req: { user: { id: string; email: string; firstName?: string; lastName?: string } }) {
    return req.user;
  }
}