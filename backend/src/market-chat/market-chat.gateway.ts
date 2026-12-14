import { Logger, OnModuleDestroy } from '@nestjs/common';
import { ConnectedSocket, MessageBody, OnGatewayConnection, OnGatewayDisconnect, OnGatewayInit, SubscribeMessage, WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma/prisma.service';
import { validateJwtPayload } from '../auth/strategies/jwt.strategy';
import { getJwtSecret } from '../common/config/jwt.config';
import { resolveCorsOrigins } from '../common/config/http-config';
import { extractSession } from '../common/auth/session-cookie';
import { tokenAllowedFor } from '../cabin/studio-session';
import { MarketChatBus } from './market-chat.bus';
import { MarketChatService } from './market-chat.service';
import { parseCookieHeader, threadRoom, userRoom, type ChatEvent } from './market-chat';

/** The socket path: under /api/ so the proxy's existing API location (and its limits) carries it. */
export const MARKET_CHAT_SOCKET_PATH = '/api/v1/market-chat/ws';
const MAX_SOCKETS_PER_USER = 8;

type ChatUser = { id: string; role: string };
type AuthedSocket = Socket & { data: { user?: ChatUser } };

/**
 * Real-time transport of the managed-market chat (socket.io).
 *
 * Auth on the handshake, same rules as the HTTP guard: a web browser's own session cookie (the
 * per-app cookie names of common/auth/session-cookie.ts; only from an allowed Origin, because a
 * cookie is sent by the browser on its own), or the mobile apps' Bearer token in `auth.token` /
 * the Authorization header. The token goes through the same checks as every request
 * (validateJwtPayload: expiry caps, active user, revoked token, deactivated business).
 *
 * Rooms: `user:<id>` (inbox badge) joined on connect; `thread:<id>` joined with `thread:join` after
 * the service confirms the user is one of the two parties or an admin (admins join read-only).
 * Messages are sent through the same service as the REST fallback.
 */
@WebSocketGateway({
  path: MARKET_CHAT_SOCKET_PATH,
  // Polling stays enabled: it is the fallback behind proxies that do not upgrade.
  transports: ['websocket', 'polling'],
  cors: { origin: true, credentials: true },
  // 64 KB: text and image links only.
  maxHttpBufferSize: 64 * 1024,
  serveClient: false,
})
export class MarketChatGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect, OnModuleDestroy {
  private readonly logger = new Logger(MarketChatGateway.name);
  @WebSocketServer() server!: Server;
  private readonly jwt = new JwtService({ secret: getJwtSecret() });
  private unsubscribe: (() => void) | null = null;
  private readonly sockets = new Map<string, number>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly chat: MarketChatService,
    private readonly bus: MarketChatBus,
  ) {}

  afterInit(server: Server) {
    this.chat.online = (userId) => (this.sockets.get(userId) ?? 0) > 0;
    // Browser handshakes are authenticated here, before any event handler runs.
    server.use((socket, next) => {
      this.authenticate(socket as AuthedSocket).then(
        () => next(),
        (err: Error) => next(err),
      );
    });
    this.unsubscribe = this.bus.subscribe((e) => this.relay(e));
  }

  onModuleDestroy() {
    this.unsubscribe?.();
  }

  /** Cookie (browser, Origin checked) or Bearer (apps) → the request user, or an error the client sees as `connect_error`. */
  private async authenticate(socket: AuthedSocket): Promise<void> {
    const headers = socket.request.headers;
    const bearerFromAuth = typeof socket.handshake.auth?.token === 'string' ? socket.handshake.auth.token : null;
    // The mobile apps send their Bearer token explicitly (`auth.token`), never through the cookie jar; a browser
    // cannot do that (its session cookie is httpOnly), so an explicit token means "app" and the cookie is ignored.
    const asApp = typeof socket.handshake.auth?.client === 'string' && /^[a-z]+-app$/.test(socket.handshake.auth.client) ? socket.handshake.auth.client : 'customer-app';
    const req = (
      bearerFromAuth
        ? { headers: { ...headers, authorization: `Bearer ${bearerFromAuth}`, 'x-montra-client': asApp }, cookies: {} }
        : { headers, cookies: parseCookieHeader(headers.cookie) }
    ) as never;
    const session = extractSession(req);
    if (!session) throw new Error('unauthorized');
    // A cookie rides along on its own, so it must come from one of our own origins (cross-site socket hijacking).
    if (session.cookieName && !this.originAllowed(headers.origin)) throw new Error('forbidden-origin');
    if (!tokenAllowedFor(session.token, 'GET', MARKET_CHAT_SOCKET_PATH)) throw new Error('unauthorized');
    let payload: unknown;
    try {
      payload = this.jwt.verify(session.token);
    } catch {
      throw new Error('unauthorized');
    }
    let user: { id: string; role: string };
    try {
      user = await validateJwtPayload(this.prisma, payload);
    } catch {
      throw new Error('unauthorized');
    }
    if ((this.sockets.get(user.id) ?? 0) >= MAX_SOCKETS_PER_USER) throw new Error('too-many-connections');
    socket.data.user = { id: user.id, role: user.role };
  }

  private originAllowed(origin: string | undefined): boolean {
    // Credentials are never allowed in the allow-all (*) CORS mode (main.ts), and a cookie is a credential.
    const { allowAll, origins } = resolveCorsOrigins();
    return !!origin && !allowAll && origins.includes(origin);
  }

  async handleConnection(socket: AuthedSocket) {
    const user = socket.data.user;
    if (!user) return socket.disconnect(true);
    this.sockets.set(user.id, (this.sockets.get(user.id) ?? 0) + 1);
    await socket.join(userRoom(user.id));
  }

  handleDisconnect(socket: AuthedSocket) {
    const user = socket.data?.user;
    if (!user) return;
    const n = (this.sockets.get(user.id) ?? 1) - 1;
    if (n <= 0) this.sockets.delete(user.id);
    else this.sockets.set(user.id, n);
  }

  /** Acks are `{ ok: true, ... }` or `{ ok: false, code, message }`; nothing here throws into the socket. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private async run(fn: () => Promise<object>): Promise<any> {
    try {
      return { ok: true, ...(await fn()) };
    } catch (err) {
      const e = err as { getStatus?: () => number; getResponse?: () => unknown; message?: string };
      const body = (e.getResponse?.() ?? {}) as { code?: string; message?: string };
      return { ok: false, code: body.code ?? (e.getStatus?.() === 404 ? 'NOT_FOUND' : 'ERROR'), message: typeof body.message === 'string' ? body.message : e.message ?? 'error', status: e.getStatus?.() };
    }
  }

  @SubscribeMessage('thread:join')
  join(@ConnectedSocket() socket: AuthedSocket, @MessageBody() body: { threadId?: string }) {
    return this.run(async () => {
      const user = socket.data.user!;
      const { side } = await this.chat.authorize(String(body?.threadId ?? ''), user);
      await socket.join(threadRoom(String(body.threadId)));
      return { side };
    });
  }

  @SubscribeMessage('thread:leave')
  async leave(@ConnectedSocket() socket: AuthedSocket, @MessageBody() body: { threadId?: string }) {
    await socket.leave(threadRoom(String(body?.threadId ?? '')));
    return { ok: true };
  }

  @SubscribeMessage('message:send')
  send(@ConnectedSocket() socket: AuthedSocket, @MessageBody() body: { threadId?: string; text?: string; attachments?: string[]; clientId?: string }) {
    return this.run(async () => {
      const user = socket.data.user!;
      const res = await this.chat.send(String(body?.threadId ?? ''), user, {
        text: typeof body?.text === 'string' ? body.text : '',
        attachments: Array.isArray(body?.attachments) ? body.attachments.filter((a): a is string => typeof a === 'string') : [],
      });
      return { ...res, clientId: body?.clientId ?? null };
    });
  }

  @SubscribeMessage('thread:read')
  read(@ConnectedSocket() socket: AuthedSocket, @MessageBody() body: { threadId?: string }) {
    return this.run(() => this.chat.markRead(String(body?.threadId ?? ''), socket.data.user!));
  }

  /** Bus → rooms: the thread's room gets the message; the two parties' user rooms get the inbox update. */
  private relay(e: ChatEvent) {
    if (!this.server) return;
    if (e.type === 'message') {
      this.server.to(threadRoom(e.threadId)).emit('message:new', { threadId: e.threadId, message: e.message });
      this.server.to(userRoom(e.customerId)).emit('inbox:update', { threadId: e.threadId, unread: e.unread.customer, side: 'CUSTOMER' });
      this.server.to(userRoom(e.traderUserId)).emit('inbox:update', { threadId: e.threadId, unread: e.unread.trader, side: 'TRADER' });
    } else if (e.type === 'job') {
      // `job.updated {jobId, version}` to every party's own room; the client refetches the job (polling stays as the fallback).
      for (const id of new Set(e.userIds)) this.server.to(userRoom(id)).emit('job.updated', { jobId: e.jobId, version: e.version });
    } else if (e.type === 'invoice') {
      const payload = { threadId: e.threadId, invoiceId: e.invoiceId, status: e.status };
      this.server.to(threadRoom(e.threadId)).emit('invoice:update', payload);
      this.server.to(userRoom(e.customerId)).emit('invoice:update', payload);
      this.server.to(userRoom(e.traderUserId)).emit('invoice:update', payload);
    } else {
      this.server.to(threadRoom(e.threadId)).emit('thread:read', { threadId: e.threadId, side: e.side });
      const target = e.side === 'CUSTOMER' ? e.customerId : e.traderUserId;
      this.server.to(userRoom(target)).emit('inbox:update', { threadId: e.threadId, unread: 0, side: e.side });
    }
  }
}
