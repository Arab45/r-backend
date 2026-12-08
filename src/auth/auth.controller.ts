import {
  Controller,
  Post,
  Body,
  Res,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import type { Response, Request } from 'express';

import { AuthService } from './auth.service';
import {
  ForgotPasswordDto,
  LoginDto,
  ResetPasswordDto,
} from './dto/create.auth.dto';
import { Client } from '../common/decorator/client.decorator';
import { JwtService } from '@nestjs/jwt';

function getRefreshToken(req: Request) {
  const cookieToken: unknown = req.cookies?.refreshToken;
  if (typeof cookieToken === 'string' && cookieToken) {
    return cookieToken;
  }
  return req.headers.authorization?.split(' ')[1];
}

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly jwtService: JwtService,
  ) {}

  @Post('/forgot-password')
  forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.authService.forgotPassword(dto.email);
  }

  @Post('/reset-password')
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.authService.resetPassword(dto.token, dto.newPassword);
  }

  @Post('/login')
  async login(
    @Body() dto: LoginDto,
    @Client() client: string,
    @Res() res: Response,
  ) {
    const tokens = await this.authService.login(dto.email, dto.password);

    if (client === 'mobile') {
      return res.json({
        ...tokens,
        expiresIn: 900,
      });
    }

    // WEB (cookies)
    res.clearCookie('accessToken', { path: '/auth' });
    res.clearCookie('refreshToken', { path: '/auth' });

    res.cookie('accessToken', tokens.accessToken, {
      httpOnly: true,
      secure: true,
      sameSite: 'none',
      path: '/',
      maxAge: 60 * 60 * 1000,
    });

    res.cookie('refreshToken', tokens.refreshToken, {
      httpOnly: true,
      secure: true,
      sameSite: 'none',
      path: '/',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    return res.json({
      message: 'Logged in',
      user: {
        userId: tokens.userId,
        username: tokens.username,
      },
    });
  }

  @Post('refresh')
  async refresh(
    @Req() req: Request,
    @Res() res: Response,
    @Client() client: string,
  ) {
    const token = getRefreshToken(req);
    if (!token) {
      throw new UnauthorizedException('No refresh token provided');
    }

    const tokens = await this.authService.refresh(token);

    if (client === 'mobile') {
      return res.json(tokens);
    }

    res.clearCookie('accessToken', { path: '/auth' });
    res.clearCookie('refreshToken', { path: '/auth' });

    res.cookie('accessToken', tokens.accessToken, {
      httpOnly: true,
      secure: true,
      sameSite: 'none',
      path: '/',
      maxAge: 15 * 60 * 1000,
    });

    res.cookie('refreshToken', tokens.refreshToken, {
      httpOnly: true,
      secure: true,
      sameSite: 'none',
      path: '/',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    return res.json({ message: 'Session refreshed' });
  }

  @Post('/logout')
  async logout(@Req() req: Request, @Res() res: Response) {
    const token = getRefreshToken(req);

    if (!token) {
      return res.status(400).json({ message: 'No refresh token provided' });
    }

    const payload = this.jwtService.verify<{ sub: string }>(token);
    await this.authService.logout(payload.sub);

    res.clearCookie('accessToken', { path: '/' });
    res.clearCookie('refreshToken', { path: '/' });
    res.clearCookie('accessToken', { path: '/auth' });
    res.clearCookie('refreshToken', { path: '/auth' });

    return res.json({ message: 'Logged out' });
  }
}
