import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';

/**
 * Rate limits per signed-in user, else per client IP. The web server calls the API on
 * behalf of browsers and forwards their IP in X-Forwarded-For ('trust proxy' in main).
 */
@Injectable()
export class AppThrottlerGuard extends ThrottlerGuard {
  protected async getTracker(req: Record<string, any>): Promise<string> {
    const userId = (req.user as { id?: string } | undefined)?.id;
    return userId ? `user:${userId}` : `ip:${req.ip as string}`;
  }
}
