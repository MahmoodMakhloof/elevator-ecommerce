import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { signMediaDeep } from './market-files';

/**
 * Part-request photos and voice notes uploaded since the security audit of
 * 2026-12-07 are private market files. Every response of the open-market
 * controllers passes through here: private URLs under `images` / `image` /
 * `voiceNoteUrl` become short-lived signed links the apps can render
 * directly (old public `/uploads/...` URLs are left as they are). The service
 * already decided who may see the response, so the link carries no more
 * access than the response itself.
 */
@Injectable()
export class SignMarketMediaInterceptor implements NestInterceptor {
  intercept(_context: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next.handle().pipe(map((body) => signMediaDeep(body)));
  }
}
