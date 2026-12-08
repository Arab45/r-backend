import type { Response, Request } from 'express';
import { JwtService } from '@nestjs/jwt';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';

describe('AuthController web sessions', () => {
  const tokens = {
    userId: 'user-id',
    username: 'Researcher',
    accessToken: 'access-token',
    refreshToken: 'refresh-token',
  };
  const login = jest.fn().mockResolvedValue(tokens);
  const refresh = jest.fn().mockResolvedValue(tokens);
  const logout = jest.fn();
  const authService = {
    login,
    refresh,
    logout,
  } as unknown as AuthService;
  const jwtService = {
    verify: jest.fn(),
  } as unknown as JwtService;
  const cookie = jest.fn();
  const clearCookie = jest.fn();
  const json = jest.fn();
  const status = jest.fn();
  const response = {
    cookie,
    clearCookie,
    json,
    status,
  } as unknown as Response;
  const controller = new AuthController(authService, jwtService);

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('scopes web auth cookies to the whole app and omits tokens from JSON', async () => {
    await controller.login(
      { email: 'researcher@example.com', password: 'password' },
      'web',
      response,
    );

    expect(cookie).toHaveBeenNthCalledWith(
      1,
      'accessToken',
      tokens.accessToken,
      expect.objectContaining({ path: '/', httpOnly: true }),
    );
    expect(cookie).toHaveBeenNthCalledWith(
      2,
      'refreshToken',
      tokens.refreshToken,
      expect.objectContaining({ path: '/', httpOnly: true }),
    );
    expect(json).toHaveBeenCalledWith({
      message: 'Logged in',
      user: { userId: tokens.userId, username: tokens.username },
    });
  });

  it('refreshes web cookies without returning tokens in JSON', async () => {
    const request = {
      cookies: { refreshToken: tokens.refreshToken },
    } as unknown as Request;

    await controller.refresh(request, response, 'web');

    expect(refresh).toHaveBeenCalledWith(tokens.refreshToken);
    expect(cookie).toHaveBeenNthCalledWith(
      1,
      'accessToken',
      tokens.accessToken,
      expect.objectContaining({ path: '/', httpOnly: true }),
    );
    expect(cookie).toHaveBeenNthCalledWith(
      2,
      'refreshToken',
      tokens.refreshToken,
      expect.objectContaining({ path: '/', httpOnly: true }),
    );
    expect(json).toHaveBeenCalledWith({
      message: 'Session refreshed',
    });
  });

  it('continues returning tokens to the mobile login client', async () => {
    await controller.login(
      { email: 'researcher@example.com', password: 'password' },
      'mobile',
      response,
    );

    expect(cookie).not.toHaveBeenCalled();
    expect(json).toHaveBeenCalledWith({
      ...tokens,
      expiresIn: 900,
    });
  });
});
