import { Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

/**
 * Like JwtAuthGuard, but never rejects an unauthenticated request.
 *
 * If a valid access token (cookie or Bearer) is present, `req.user` is
 * populated exactly as with JwtAuthGuard. If it is absent, invalid, or
 * expired, the request still proceeds — anonymously, with `req.user`
 * undefined. Use on endpoints that are open to everyone but want to know
 * who the caller is when they happen to be logged in (e.g. the public
 * spare-parts chatbot, which ties conversations to a customer when signed in).
 */
@Injectable()
export class OptionalJwtAuthGuard extends AuthGuard('jwt') {
  handleRequest<TUser = unknown>(_err: unknown, user: TUser | false): TUser | undefined {
    return user || undefined;
  }
}
