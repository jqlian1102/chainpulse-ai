import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';

@Injectable()
export class ChatThrottleGuard implements CanActivate {
  private readonly buckets = new Map<string, number[]>();

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<{
      ip?: string;
      method?: string;
      route?: { path?: string };
    }>();
    const ip = request.ip ?? 'unknown';
    const method = request.method ?? 'GET';
    const path = request.route?.path ?? 'unknown';
    const limit = method === 'POST' ? 10 : 60;
    const key = `${ip}:${method}:${path}`;
    const now = Date.now();
    const recent = (this.buckets.get(key) ?? []).filter((timestamp) => now - timestamp < 60_000);

    if (recent.length >= limit) {
      throw new HttpException('chat rate limit exceeded', HttpStatus.TOO_MANY_REQUESTS);
    }

    recent.push(now);
    this.buckets.set(key, recent);
    return true;
  }
}
