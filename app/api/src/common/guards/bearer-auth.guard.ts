import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import { FIXED_TEST_BEARER_TOKEN } from '../auth/test-token';
import { IS_PUBLIC_ROUTE } from '../decorators/public.decorator';

@Injectable()
export class BearerAuthGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_ROUTE, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<{ headers?: { authorization?: string } }>();
    const authorization = request.headers?.authorization;

    if (!authorization?.startsWith('Bearer ')) {
      throw new UnauthorizedException('missing bearer token');
    }

    const token = authorization.slice('Bearer '.length).trim();

    if (token !== this.getExpectedToken()) {
      throw new UnauthorizedException('invalid bearer token');
    }

    return true;
  }

  private getExpectedToken(): string {
    // The fixed fallback keeps local verification stable while the project stays in local-token mode.
    return process.env.API_AUTH_TOKEN || process.env.JWT_SECRET || FIXED_TEST_BEARER_TOKEN;
  }
}
