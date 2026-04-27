import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import { BearerAuthGuard } from '../src/common/guards/bearer-auth.guard';

describe('BearerAuthGuard', () => {
  function createContext(authorization?: string): ExecutionContext {
    return {
      getHandler: () => 'handler',
      getClass: () => 'controller',
      switchToHttp: () => ({
        getRequest: () => ({
          headers: {
            authorization,
          },
        }),
      }),
    } as unknown as ExecutionContext;
  }

  it('allows requests with the configured bearer token', async () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue(false),
    } as unknown as Reflector;
    const guard = new BearerAuthGuard(reflector);

    process.env.API_AUTH_TOKEN = 'phase1-token';

    await expect(
      guard.canActivate(createContext('Bearer phase1-token')),
    ).resolves.toBe(true);
  });

  it('rejects requests without a matching bearer token', async () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue(false),
    } as unknown as Reflector;
    const guard = new BearerAuthGuard(reflector);

    process.env.API_AUTH_TOKEN = 'phase1-token';

    await expect(guard.canActivate(createContext())).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('bypasses auth for public handlers', async () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue(true),
    } as unknown as Reflector;
    const guard = new BearerAuthGuard(reflector);

    process.env.API_AUTH_TOKEN = 'phase1-token';

    await expect(guard.canActivate(createContext())).resolves.toBe(true);
  });
});
