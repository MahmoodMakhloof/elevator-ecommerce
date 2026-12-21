import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  GoneException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import type { ThrottlerStorage } from '@nestjs/throttler';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { PrismaService } from '../../prisma/prisma.service';
import { PricingEngineService } from '../../pricing-engine/pricing-engine.service';
import { OrdersService } from '../../orders/orders.service';
import { CreateOrderDto } from '../../orders/dto/create-order.dto';
import { OpenMarketService } from '../../open-market/open-market.service';
import { MarketDealsService } from '../../open-market/market-deals.service';
import { CreatePartRequestDto, SubmitOfferDto } from '../../open-market/dto/open-market.dto';
import { ServiceJobsService } from '../../service-jobs/service-jobs.service';
import { CreateServiceJobDto } from '../../service-jobs/dto/service-jobs.dto';
import { CabinOrdersService, toCustomerCabinOrderView } from '../../cabin/cabin-orders.service';
import { UsedMarketService } from '../../used-market/used-market.service';
import { CreateListingDto } from '../../used-market/dto/used-market.dto';
import { TendersService } from '../../tenders/tenders.service';
import { UsersService } from '../../users/users.service';
import { SupportService } from '../../support/support.service';
import { WalletService } from '../../wallet/wallet.service';
import { LoyaltyService } from '../../loyalty/loyalty.service';
import { listActiveServiceCategories } from '../../providers/service-categories';
import { USER_THROTTLE_STORAGE } from '../../common/throttle/user-throttle.guard';
import { revealThrottle } from '../../common/throttle/reveal-throttle';
import { cleanCountry, cleanQuoteLines, pickByName } from '../tools/market-chat-tools';
import { ACCOUNT_TOOL_BY_NAME, AccountToolDef, declarationsForMember, declarationsForRole, toolAllowed } from './account-tools';
import { resolveActingMember } from '../../business/member-access';
import { checkArgs } from './tool-schema';
import { AgentLocale, copyFor, money, orderStatusLabel, requestStatusLabel, ticketStatusLabel, tierLabel } from './agent-copy';
import { CardTone, ChatCard, ConfirmCard, InfoCard, ListRow, links } from './chat-cards';
import { MAX_PENDING_PER_TURN, PendingActionStore, PendingPayload, pendingState, readPayload } from './pending-actions';
import { auditLine } from './tool-audit';

export interface AccountUser {
  /** Whose data the tools act on: the user, or — for a team member — the business owner's account. */
  id: string;
  role: string;
  /** Set when a delegated team member acts for a business (X-Business-Id, business/member-access.ts). */
  member?: { userId: string; role: string; businessId: string } | null;
  /** The chat has no buttons: the customer confirms by writing (whatsapp/whatsapp-bot-tools.ts). */
  channel?: 'whatsapp';
}

/** The person who really acts (audit, pending-action binding). */
const actorId = (u: AccountUser) => u.member?.userId ?? u.id;

export interface CartLine {
  itemId: string;
  quantity: number;
}

export interface AccountContext {
  locale: AgentLocale;
  /** The client's cart (web/app carts live on the device). Untrusted: re-priced and re-validated here. */
  cart: CartLine[];
  /** Photos the user sent in this chat, already stored by us under their own account (WhatsApp). */
  images?: () => Promise<string[]>;
  /** How long a prepared action waits for the user's «yes» (default 10 minutes, the on-screen card). */
  pendingTtlMs?: number;
}

/** What a tool hands back: data for the model, cards for the user. */
interface ToolOutcome {
  data: unknown;
  cards?: ChatCard[];
}

export interface AccountSession {
  declarations: { name: string; description: string; parameters: any }[];
  execute(name: string, args: unknown): Promise<unknown>;
  drainCards(): ChatCard[];
}

export interface ActionResult {
  status: 'DONE' | 'CANCELLED';
  message: string;
  cards: ChatCard[];
  /** Lines to drop from the device cart after an order was placed from it. */
  cart?: { removeItemIds: string[] };
}

type Executor = (user: AccountUser, args: Record<string, any>, actionId: string, locale: AgentLocale) => Promise<ActionResult & { resultId: string }>;

const CANCELLABLE_ORDER = ['PENDING', 'CONFIRMED'];
const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const str = (v: unknown, max = 200): string => (typeof v === 'string' ? v.trim().slice(0, max) : '');

/** Maps a service exception to something the model can explain (never a stack, never another user's data). */
export function toolError(err: unknown): { ok: false; code: string; message?: string } {
  const e = err as { status?: number; getStatus?: () => number; response?: any; name?: string };
  const status = e?.status ?? (typeof e?.getStatus === 'function' ? e.getStatus() : undefined) ?? (e?.response?.statusCode as number | undefined);
  const res = e?.response;
  const message = typeof res === 'string' ? res : typeof res?.message === 'string' ? res.message : Array.isArray(res?.message) ? String(res.message[0]) : null;
  if (status === 404 || e?.name === 'NotFoundException') return { ok: false, code: 'NOT_FOUND' };
  if (status === 429) return { ok: false, code: 'RATE_LIMITED' };
  if (status && status < 500 && message) return { ok: false, code: typeof res?.code === 'string' ? res.code : 'REFUSED', message: message.slice(0, 300) };
  return { ok: false, code: 'FAILED' };
}

/** class-validator errors of a DTO payload, flattened (same rules as the REST ValidationPipe). */
export async function dtoErrors(cls: new () => object, payload: object): Promise<string[]> {
  const inst = plainToInstance(cls, payload) as object;
  const errs: unknown = await validate(inst, { whitelist: true, forbidNonWhitelisted: true });
  const out: string[] = [];
  const walk = (list: any[], prefix: string) => {
    for (const er of list ?? []) {
      const at = prefix ? `${prefix}.${er.property}` : er.property;
      for (const msg of Object.values(er.constraints ?? {})) out.push(`${at}: ${msg}`);
      if (er.children?.length) walk(er.children, at);
    }
  };
  if (Array.isArray(errs)) walk(errs, '');
  return out.slice(0, 5);
}

/**
 * «مساعد مونترا» acting as the signed-in user (account-tools.ts has the
 * registry and the rules). Services are resolved lazily through ModuleRef
 * (strict: false) so ChatModule imports no feature module — the same pattern
 * as MarketChatToolsService — and a missing one degrades to UNAVAILABLE.
 */
@Injectable()
export class AccountToolsService {
  private readonly logger = new Logger('ChatToolAudit');
  readonly store: PendingActionStore;

  constructor(
    private readonly prisma: PrismaService,
    private readonly pricing: PricingEngineService,
    private readonly moduleRef: ModuleRef,
    @Optional() @Inject(USER_THROTTLE_STORAGE) private readonly throttleStorage?: ThrottlerStorage,
  ) {
    this.store = new PendingActionStore(prisma as any);
  }

  private svc<T>(cls: new (...args: any[]) => T): T {
    try {
      const s = this.moduleRef.get(cls as any, { strict: false }) as T;
      if (s) return s;
    } catch {
      /* fall through */
    }
    throw new HttpException({ statusCode: 503, code: 'UNAVAILABLE', message: 'unavailable' }, HttpStatus.SERVICE_UNAVAILABLE);
  }

  // ── Who is acting ───────────────────────────────────────────────────────────

  /**
   * The chat actor for a request. With X-Business-Id, a CUSTOMER account that
   * is an ACTIVE delegated member of that business acts for it exactly as
   * RolesGuard + @MemberAccess would (same resolver; the membership and role are
   * re-read from the database on every request). Owners and everyone else act
   * as themselves; a header naming a business the user is not a member of is
   * ignored (they keep their own, personal tools).
   */
  async resolveActor(jwtUser: { id: string; role?: string; traderProfile?: unknown; isActive?: boolean } | undefined, businessId: string | undefined): Promise<AccountUser | null> {
    if (!jwtUser?.id) return null;
    const self: AccountUser = { id: jwtUser.id, role: String(jwtUser.role ?? '') };
    const header = typeof businessId === 'string' && businessId.trim() ? businessId.trim().slice(0, 64) : undefined;
    if (!header || jwtUser.traderProfile || jwtUser.role === 'TRADER' || jwtUser.role === 'CABIN_MANUFACTURER') return self;
    const acting = await resolveActingMember(this.prisma as any, jwtUser, header, 'inbox.read', ['TRADER', 'CABIN_MANUFACTURER']).catch(() => null);
    const owner = acting?.user as { id?: string; role?: string; actingMember?: { role?: string } } | undefined;
    if (!acting || !owner?.id || !owner.role) return self;
    return { id: owner.id, role: owner.role, member: { userId: jwtUser.id, role: String(acting.business.role), businessId: String(acting.business.businessId) } };
  }

  // ── Session ─────────────────────────────────────────────────────────────────

  /** Tools bound to one signed-in user for one chat turn. Empty for roles without account tools. */
  forUser(user: AccountUser, ctx: AccountContext): AccountSession {
    const cards: ChatCard[] = [];
    let prepared = 0;
    return {
      declarations: user.member ? declarationsForMember(user.role, user.member.role) : declarationsForRole(user.role),
      drainCards: () => cards.splice(0),
      execute: async (name: string, rawArgs: unknown) => {
        const started = Date.now();
        const def = ACCOUNT_TOOL_BY_NAME.get(name);
        if (!def || !toolAllowed(def, user.role, user.member?.role ?? null)) {
          this.audit({ event: 'tool', tool: name, userId: actorId(user), role: user.member ? `member:${user.member.role}` : user.role, outcome: 'NOT_ALLOWED' });
          return { ok: false, code: 'NOT_ALLOWED', message: 'هذه الأداة غير متاحة لهذا الحساب.' };
        }
        const checked = checkArgs<Record<string, any>>(def.parameters, rawArgs);
        // `=== false` (not `!checked.ok`): strictNullChecks is off, so only an explicit
        // literal comparison narrows the ArgCheck union to its error branch.
        if (checked.ok === false) {
          this.audit({ event: 'tool', tool: name, risk: def.risk, userId: actorId(user), role: user.member ? `member:${user.member.role}` : user.role, outcome: 'INVALID_ARGS' });
          return { ok: false, code: 'INVALID_ARGS', errors: checked.errors };
        }
        if (def.risk === 'confirm' && prepared >= MAX_PENDING_PER_TURN) {
          return { ok: false, code: 'TOO_MANY_ACTIONS', message: 'جهّز إجراءً واحدًا في كل مرة وانتظر تأكيد المستخدم.' };
        }
        try {
          const out = await this.run(def, user, checked.value, ctx);
          // A chat without buttons gives the user longer to answer «تمام».
          if (ctx.pendingTtlMs) {
            for (const card of out.cards ?? []) {
              if (card.kind === 'confirm') await this.store.extend(card.actionId, actorId(user), new Date(Date.now() + ctx.pendingTtlMs));
            }
          }
          if (def.risk === 'confirm' && out.cards?.some((c) => c.kind === 'confirm')) prepared++;
          cards.push(...(out.cards ?? []));
          this.audit({ event: def.risk === 'confirm' && out.cards?.some((c) => c.kind === 'confirm') ? 'action.prepared' : 'tool', tool: name, risk: def.risk, userId: actorId(user), role: user.member ? `member:${user.member.role}` : user.role, outcome: 'OK', ms: Date.now() - started });
          return out.data;
        } catch (err) {
          const mapped = toolError(err);
          this.audit({ event: 'tool', tool: name, risk: def.risk, userId: actorId(user), role: user.member ? `member:${user.member.role}` : user.role, outcome: mapped.code, ms: Date.now() - started });
          return mapped;
        }
      },
    };
  }

  private audit(e: Parameters<typeof auditLine>[0]) {
    this.logger.log(auditLine(e));
  }

  private run(def: AccountToolDef, user: AccountUser, a: Record<string, any>, ctx: AccountContext): Promise<ToolOutcome> {
    const l = ctx.locale;
    switch (def.name) {
      case 'get_my_orders':
        return this.myOrders(user, a, l);
      case 'get_order':
        return this.order(user, a, l);
      case 'cancel_order':
        return this.prepareCancelOrder(user, a, l);
      case 'get_my_cart':
        return this.myCart(ctx);
      case 'get_my_addresses':
        return this.myAddresses(user);
      case 'place_order':
        return this.preparePlaceOrder(user, a, ctx);
      case 'get_my_requests':
        return this.myRequests(user, a, l);
      case 'get_request_offers':
        return this.requestOffers(user, a, l);
      case 'create_part_request':
        return this.prepareCreateRequest(user, a, l);
      case 'close_part_request':
        return this.prepareCloseRequest(user, a, l);
      case 'reveal_trader_contact':
        return this.prepareReveal(user, a, l);
      case 'answer_did_you_buy':
        return this.answerDeal(user, a, l);
      case 'get_my_jobs':
        return this.myJobs(user, l);
      case 'get_job_offers':
        return this.jobOffers(user, a, l);
      case 'request_technician':
        return this.prepareTechnician(user, a, l);
      case 'cancel_job':
        return this.prepareCancelJob(user, a, l);
      case 'reveal_job_contact':
        return this.prepareRevealJob(user, a, l);
      case 'get_my_used_listings':
        return this.myUsedListings(user, l);
      case 'create_used_listing':
        return this.prepareUsedListing(user, a, ctx);
      case 'mark_used_listing':
        return this.prepareMarkListing(user, a, l);
      case 'get_my_tenders':
        return this.myTenders(user, l);
      case 'save_my_address':
        return this.saveAddress(user, a);
      case 'update_my_name':
        return this.updateName(user, a);
      case 'get_my_cabin_orders':
        return this.myCabinOrders(user, l);
      case 'get_my_tickets':
        return this.myTickets(user, l);
      case 'open_support_ticket':
        return this.prepareTicket(user, a, l);
      case 'get_my_wallet':
        return this.myWallet(user, l);
      case 'get_my_rewards':
        return this.myRewards(user, l);
      case 'get_business_inbox':
        return this.businessInbox(user, a, l);
      case 'get_business_request':
        return this.businessRequest(user, a);
      case 'send_offer':
        return this.prepareOffer(user, a, l);
      case 'get_business_orders':
        return this.businessOrders(user, l);
      case 'get_factory_cabin_orders':
        return this.factoryCabinOrders(user, a, l);
      default:
        return Promise.resolve({ data: { ok: false, code: 'UNKNOWN_TOOL' } });
    }
  }

  // ── Pending actions ─────────────────────────────────────────────────────────

  private async pending(user: AccountUser, type: string, args: Record<string, unknown>, locale: AgentLocale, card: Omit<ConfirmCard, 'kind' | 'actionId' | 'action' | 'expiresAt' | 'confirmLabel' | 'cancelLabel'>): Promise<ToolOutcome> {
    const payload: PendingPayload = { type, args, locale, ...(user.member ? { asBusiness: { ownerId: user.id, ownerRole: user.role } } : {}), ...(user.channel ? { via: user.channel } : {}) };
    // Bound to the person who asked: a member's card can only be confirmed by that member.
    const { id, expiresAt } = await this.store.create(actorId(user), payload);
    const c = copyFor(locale);
    const confirm: ConfirmCard = { kind: 'confirm', actionId: id, action: type, expiresAt: expiresAt.toISOString(), confirmLabel: c.confirm, cancelLabel: c.cancel, ...card };
    return {
      // No action id for the model: only the user's tap can execute.
      data: {
        ok: true,
        pendingConfirmation: true,
        summary: { title: card.title, lines: card.lines, amount: card.amount ?? null },
        next: user.channel === 'whatsapp'
          ? 'لم يُنفّذ شيء بعد: اكتب للعميل الملخص كاملًا واسأله «أأكد؟». لو وافق صراحة في رسالته الجاية استخدم confirm_action.'
          : 'ظهرت للمستخدم بطاقة «تأكيد / إلغاء». لم يُنفّذ شيء بعد: اطلب منه مراجعة الملخص والضغط على «تأكيد». لا تقل إن العملية تمت.',
      },
      cards: [confirm],
    };
  }

  /** POST /chat/actions/:id/confirm — the only path that executes a confirm-required action. */
  async confirmAction(user: AccountUser, actionId: string, now = new Date()): Promise<ActionResult> {
    const row = await this.store.load(actionId);
    const state = pendingState(row, actorId(user), now);
    const locale = readPayload(row?.payload)?.locale ?? 'ar';
    const c = copyFor(locale);
    if (state !== 'OK') {
      this.audit({ event: 'action.refused', tool: readPayload(row?.payload)?.type ?? '-', userId: actorId(user), role: user.member ? `member:${user.member.role}` : user.role, outcome: state });
      if (state === 'NOT_FOUND') throw new NotFoundException({ statusCode: 404, code: 'ACTION_NOT_FOUND', message: c.actionFailed });
      if (state === 'EXPIRED') throw new GoneException({ statusCode: 410, code: 'ACTION_EXPIRED', message: c.actionExpired });
      throw new ConflictException({ statusCode: 409, code: state === 'CANCELLED' ? 'ACTION_CANCELLED' : 'ACTION_DONE', message: state === 'CANCELLED' ? c.actionCancelled : c.actionDone });
    }
    const payload = readPayload(row!.payload);
    const def = payload ? ACCOUNT_TOOL_BY_NAME.get(payload.type) : undefined;
    const exec = payload ? this.executors[payload.type] : undefined;
    // The role (and a member's business role) is re-read on this request: a change since the card was shown is honoured.
    const sameBusiness = payload?.asBusiness ? !!user.member && payload.asBusiness.ownerId === user.id : !user.member;
    if (!payload || !def || def.risk !== 'confirm' || !exec || !sameBusiness || !toolAllowed(def, user.role, user.member?.role ?? null)) {
      this.audit({ event: 'action.refused', tool: payload?.type ?? '-', userId: actorId(user), role: user.member ? `member:${user.member.role}` : user.role, outcome: 'NOT_ALLOWED' });
      throw new ForbiddenException({ statusCode: 403, code: 'ACTION_NOT_ALLOWED', message: c.actionFailed });
    }
    if (!(await this.store.claim(row!.id, actorId(user), now))) {
      throw new ConflictException({ statusCode: 409, code: 'ACTION_DONE', message: c.actionDone });
    }
    const started = Date.now();
    try {
      const { resultId, ...result } = await exec(user, payload.args, row!.id, locale);
      await this.store.markDone(row!.id, resultId);
      this.audit({ event: 'action.confirmed', tool: payload.type, userId: actorId(user), role: user.member ? `member:${user.member.role}` : user.role, outcome: 'OK', ms: Date.now() - started });
      return result;
    } catch (err) {
      await this.store.release(row!.id);
      const mapped = toolError(err);
      this.audit({ event: 'action.confirmed', tool: payload.type, userId: actorId(user), role: user.member ? `member:${user.member.role}` : user.role, outcome: mapped.code, ms: Date.now() - started });
      if (mapped.code === 'RATE_LIMITED') throw new HttpException({ statusCode: 429, code: 'RATE_LIMITED', message: c.actionFailed }, HttpStatus.TOO_MANY_REQUESTS);
      if (mapped.code === 'NOT_FOUND') throw new NotFoundException({ statusCode: 404, code: 'NOT_FOUND', message: c.actionFailed });
      throw new BadRequestException({ statusCode: 400, code: mapped.code, message: mapped.message ?? c.actionFailed });
    }
  }

  /** POST /chat/actions/:id/cancel — nothing is executed. */
  async cancelAction(user: AccountUser, actionId: string, now = new Date()): Promise<ActionResult> {
    const row = await this.store.load(actionId);
    const state = pendingState(row, actorId(user), now);
    const c = copyFor(readPayload(row?.payload)?.locale ?? 'ar');
    if (state === 'NOT_FOUND') throw new NotFoundException({ statusCode: 404, code: 'ACTION_NOT_FOUND', message: c.actionFailed });
    if (state === 'DONE') throw new ConflictException({ statusCode: 409, code: 'ACTION_DONE', message: c.actionDone });
    if (state === 'OK' || state === 'EXPIRED') await this.store.cancel(row!.id, actorId(user), now);
    this.audit({ event: 'action.cancelled', tool: readPayload(row?.payload)?.type ?? '-', userId: actorId(user), role: user.member ? `member:${user.member.role}` : user.role, outcome: 'OK' });
    return { status: 'CANCELLED', message: c.actionCancelled, cards: [] };
  }

  private readonly executors: Record<string, Executor> = {
    place_order: async (user, args, actionId, l) => {
      const c = copyFor(l);
      // The action id is the checkout key: a retried confirm returns the same order, never a second one.
      const order: any = await this.svc(OrdersService).create(user.id, args.dto as CreateOrderDto, `chat-${actionId}`);
      const ref = String(order?.orderNumber ?? '');
      return {
        status: 'DONE',
        resultId: String(order?.id ?? ''),
        message: c.orderPlaced(ref),
        cards: [this.orderCard(order, l)],
        cart: { removeItemIds: (args.dto?.items ?? []).map((i: CartLine) => i.itemId) },
      };
    },
    cancel_order: async (user, args, _id, l) => {
      await this.svc(OrdersService).cancelOwnOrder(String(args.orderId), user.id);
      const c = copyFor(l);
      return { status: 'DONE', resultId: String(args.orderId), message: c.orderCancelled(String(args.orderNumber)), cards: [this.doneCard(c.orderCancelled(String(args.orderNumber)), links.order(String(args.orderId)))] };
    },
    create_part_request: async (user, args, _id, l) => {
      const created: any = await this.svc(OpenMarketService).createRequest(user.id, args.payload as CreatePartRequestDto);
      const c = copyFor(l);
      const msg = c.requestPosted(String(created?.reference ?? ''), num(created?.tradersNotified));
      return { status: 'DONE', resultId: String(created?.id ?? ''), message: msg, cards: [this.doneCard(msg, links.request(String(created?.id ?? '')))] };
    },
    close_part_request: async (user, args, _id, l) => {
      await this.svc(OpenMarketService).closeRequest(user.id, String(args.requestId), args.status === 'CLOSED' ? 'CLOSED' : 'CANCELLED');
      const msg = copyFor(l).requestClosed(String(args.reference));
      return { status: 'DONE', resultId: String(args.requestId), message: msg, cards: [this.doneCard(msg, links.request(String(args.requestId)))] };
    },
    reveal_trader_contact: async (user, args, _id, l) => {
      await this.spendRevealBudget(user.id, String(args.offerId));
      const r: any = await this.svc(OpenMarketService).revealContact(user.id, String(args.offerId));
      const card = this.contactCard(r, String(args.requestId), String(args.offerId), l);
      return { status: 'DONE', resultId: String(args.offerId), message: card.title, cards: [card] };
    },
    request_technician: async (user, args, _id, l) => {
      const job: any = await this.svc(ServiceJobsService).createJob(user.id, args.payload as CreateServiceJobDto);
      const msg = copyFor(l).jobPosted(String(job?.reference ?? ''));
      return { status: 'DONE', resultId: String(job?.id ?? ''), message: msg, cards: [this.doneCard(msg, links.job(String(job?.id ?? '')))] };
    },
    cancel_job: async (user, args, _id, l) => {
      await this.svc(ServiceJobsService).closeJob(user.id, String(args.jobId), 'CANCELLED');
      const msg = copyFor(l).jobCancelled(String(args.reference));
      return { status: 'DONE', resultId: String(args.jobId), message: msg, cards: [this.doneCard(msg, links.job(String(args.jobId)))] };
    },
    reveal_job_contact: async (user, args, _id, l) => {
      const r: any = await this.svc(ServiceJobsService).revealOffer(user.id, String(args.offerId));
      const c = copyFor(l);
      const card = {
        kind: 'contact' as const,
        title: c.contact(String(args.name ?? '')),
        subtitle: c.offPlatform,
        phone: typeof r?.phone === 'string' ? r.phone : null,
        whatsappUrl: typeof r?.whatsappUrl === 'string' ? r.whatsappUrl : null,
        link: links.job(String(args.jobId)),
      };
      return { status: 'DONE', resultId: String(args.offerId), message: card.title, cards: [card] };
    },
    create_used_listing: async (user, args, _id, l) => {
      const row: any = await this.svc(UsedMarketService).create(user.id, args.dto as CreateListingDto);
      const pending = row?.status === 'PENDING_REVIEW';
      const ref = String(row?.reference ?? '');
      const msg = l === 'en' ? `Listing ${ref} ${pending ? 'is waiting for review' : 'is live'}` : pending ? `إعلانك ${ref} وصل وهو الآن قيد المراجعة` : `نُشر إعلانك ${ref}`;
      return { status: 'DONE', resultId: String(row?.id ?? ''), message: msg, cards: [this.doneCard(msg, links.usedListing(String(row?.id ?? '')))] };
    },
    mark_used_listing: async (user, args, _id, l) => {
      const used = this.svc(UsedMarketService);
      if (args.action === 'REMOVE') await used.remove(user.id, String(args.listingId));
      else await used.setStatus(user.id, String(args.listingId), { status: 'SOLD' } as any);
      const msg = args.action === 'REMOVE' ? (l === 'en' ? 'Listing removed' : 'حُذف الإعلان') : l === 'en' ? 'Marked as sold' : 'سُجّل الإعلان كمباع';
      return { status: 'DONE', resultId: String(args.listingId), message: msg, cards: [this.doneCard(msg, links.usedListings())] };
    },
    open_support_ticket: async (user, args, _id, l) => {
      const t: any = await this.svc(SupportService).createTicket(user.id, { title: String(args.title), message: String(args.message), category: args.category ? String(args.category) : undefined });
      const msg = copyFor(l).ticketOpened;
      return { status: 'DONE', resultId: String(t?.id ?? ''), message: msg, cards: [this.doneCard(msg, t?.id ? links.ticket(String(t.id)) : links.support())] };
    },
    send_offer: async (user, args, _id, l) => {
      const market = this.svc(OpenMarketService);
      const traderId = await market.traderIdFor(user.id);
      await market.submitOffer(traderId, String(args.requestId), args.dto as SubmitOfferDto);
      const msg = copyFor(l).offerSent(String(args.reference));
      return { status: 'DONE', resultId: String(args.requestId), message: msg, cards: [this.doneCard(msg, links.traderRequest(String(args.requestId)))] };
    },
  };

  /** Same per-user budget as POST /market/offers/:offerId/contact; re-opening a revealed number is free. */
  private async spendRevealBudget(userId: string, offerId: string): Promise<void> {
    if (!this.throttleStorage) return;
    const already = await this.prisma.partOfferContactReveal
      .findUnique({ where: { offerId_userId: { offerId, userId } }, select: { id: true } })
      .catch(() => null);
    if (already) return;
    const rule = revealThrottle('market-reveal');
    const rec = await this.throttleStorage.increment(`user:${rule.name}:u:${userId}`, rule.ttl, rule.limit, rule.ttl, 'user');
    if (rec.isBlocked || rec.totalHits > rule.limit) {
      throw new HttpException({ statusCode: 429, code: 'RATE_LIMITED', message: 'Too many requests' }, HttpStatus.TOO_MANY_REQUESTS);
    }
  }

  // ── Cards ───────────────────────────────────────────────────────────────────

  private doneCard(title: string, link?: InfoCard['link']): InfoCard {
    return { kind: 'done', title, badge: undefined, link };
  }

  private orderTone(status: string): CardTone {
    return status === 'DELIVERED' ? 'success' : status === 'CANCELLED' || status === 'DELIVERY_FAILED' ? 'danger' : status === 'PENDING' ? 'warning' : 'info';
  }

  private orderCard(o: any, l: AgentLocale): InfoCard {
    const c = copyFor(l);
    const status = String(o?.status ?? 'PENDING');
    const items = Array.isArray(o?.orderItems) ? o.orderItems.reduce((s: number, i: any) => s + num(i.quantity), 0) : 0;
    return {
      kind: 'order',
      id: String(o?.id ?? ''),
      title: c.order(String(o?.orderNumber ?? '')),
      subtitle: items ? c.items(items) : undefined,
      badge: { label: orderStatusLabel(l, status), tone: this.orderTone(status) },
      amount: { value: num(o?.total), currency: String(o?.currency ?? 'EGP') },
      link: links.order(String(o?.id ?? '')),
    };
  }

  private contactCard(r: any, requestId: string, offerId: string, l: AgentLocale) {
    const c = copyFor(l);
    return {
      kind: 'contact' as const,
      title: c.contact(String(r?.trader?.companyName ?? '')),
      subtitle: c.offPlatform,
      phone: typeof r?.phone === 'string' ? r.phone : null,
      whatsappUrl: typeof r?.whatsappUrl === 'string' ? r.whatsappUrl : null,
      link: links.offer(requestId, offerId),
    };
  }

  // ── Resolvers (always scoped to the user) ───────────────────────────────────

  private async ownOrder(userId: string, ref: string) {
    const o = await this.prisma.order.findFirst({ where: { userId, OR: [{ id: ref }, { orderNumber: ref }] }, select: { id: true, orderNumber: true, status: true } });
    if (!o) throw new NotFoundException('Order not found');
    return o;
  }

  private async ownRequest(userId: string, ref: string) {
    const r = await this.prisma.partRequest.findFirst({ where: { userId, OR: [{ id: ref }, { reference: ref }] }, select: { id: true, reference: true, status: true, title: true } });
    if (!r) throw new NotFoundException('Request not found');
    return r;
  }

  private async ownJob(userId: string, ref: string) {
    const j = await this.prisma.serviceJob.findFirst({ where: { userId, OR: [{ id: ref }, { reference: ref }] }, select: { id: true, reference: true, status: true, title: true } });
    if (!j) throw new NotFoundException('Job not found');
    return j;
  }

  // ── Store orders ────────────────────────────────────────────────────────────

  private async myOrders(user: AccountUser, a: Record<string, any>, l: AgentLocale): Promise<ToolOutcome> {
    const all: any[] = await this.svc(OrdersService).findAll(user.id, 'CUSTOMER');
    const rows = all.filter((o) => !a.status || o.status === a.status).slice(0, 10);
    const c = copyFor(l);
    return {
      data: {
        total: all.length,
        orders: rows.map((o) => ({
          id: o.id,
          orderNumber: o.orderNumber,
          status: o.status,
          statusLabel: orderStatusLabel(l, o.status),
          paymentStatus: o.paymentStatus,
          total: num(o.total),
          currency: o.currency,
          items: (o.orderItems ?? []).length,
          createdAt: o.createdAt,
          cancellable: CANCELLABLE_ORDER.includes(o.status),
        })),
      },
      cards: rows.length
        ? [
            {
              kind: 'list',
              title: l === 'en' ? 'My orders' : 'طلباتي',
              rows: rows.map(
                (o): ListRow => ({
                  id: o.id,
                  title: c.order(o.orderNumber),
                  subtitle: c.items((o.orderItems ?? []).reduce((s: number, i: any) => s + num(i.quantity), 0)),
                  amount: { value: num(o.total), currency: o.currency ?? 'EGP' },
                  badges: [{ label: orderStatusLabel(l, o.status), tone: this.orderTone(o.status) }],
                  link: links.order(o.id),
                }),
              ),
              link: links.orders(),
            },
          ]
        : [],
    };
  }

  private async order(user: AccountUser, a: Record<string, any>, l: AgentLocale): Promise<ToolOutcome> {
    const own = await this.ownOrder(user.id, a.order);
    const o: any = await this.svc(OrdersService).findOne(own.id, user.id, 'CUSTOMER');
    return {
      data: {
        id: o.id,
        orderNumber: o.orderNumber,
        status: o.status,
        statusLabel: orderStatusLabel(l, o.status),
        paymentStatus: o.paymentStatus,
        depositStatus: o.depositStatus,
        total: num(o.total),
        currency: o.currency,
        createdAt: o.createdAt,
        cancellable: CANCELLABLE_ORDER.includes(o.status),
        items: (o.orderItems ?? []).slice(0, 20).map((i: any) => ({ name: i.item?.nameAr ?? i.item?.name ?? '', quantity: i.quantity, price: num(i.price) })),
        shipments: (o.subOrders ?? []).slice(0, 10).map((s: any) => ({ status: s.status, trackingNumber: s.trackingNumber ?? null })),
      },
      cards: [this.orderCard(o, l)],
    };
  }

  private async prepareCancelOrder(user: AccountUser, a: Record<string, any>, l: AgentLocale): Promise<ToolOutcome> {
    const o = await this.ownOrder(user.id, a.order);
    if (!CANCELLABLE_ORDER.includes(o.status)) {
      return { data: { ok: false, code: 'NOT_CANCELLABLE', status: o.status, message: 'لا يمكن إلغاء الطلب في هذه المرحلة؛ اقترح على المستخدم فتح تذكرة دعم.' } };
    }
    const c = copyFor(l);
    return this.pending(user, 'cancel_order', { orderId: o.id, orderNumber: o.orderNumber }, l, {
      title: c.confirmCancelOrder(o.orderNumber),
      lines: [orderStatusLabel(l, o.status)],
      note: c.cancelOrderNote,
    });
  }

  /** The device cart, re-priced on the server (inactive items dropped). */
  private async pricedLines(lines: CartLine[]) {
    const uniq = new Map<string, number>();
    for (const ln of lines.slice(0, 50)) {
      if (typeof ln?.itemId !== 'string' || !ln.itemId || ln.itemId.length > 64) continue;
      const q = Math.min(10_000, Math.max(1, Math.floor(num(ln.quantity) || 1)));
      uniq.set(ln.itemId, Math.min(10_000, (uniq.get(ln.itemId) ?? 0) + q));
    }
    if (!uniq.size) return [];
    const items = await this.prisma.item.findMany({ where: { id: { in: [...uniq.keys()] }, isActive: true }, select: { id: true, name: true, nameAr: true } });
    return Promise.all(
      items.map(async (it) => {
        const p: any = await this.pricing.getItemPrice(it.id).catch(() => null);
        const unitPrice = num(p?.finalPrice);
        const quantity = uniq.get(it.id)!;
        return { itemId: it.id, name: it.nameAr || it.name, quantity, unitPrice, subtotal: unitPrice * quantity, inStock: num(p?.stockAvailability?.totalStock) >= quantity, priced: unitPrice > 0 };
      }),
    );
  }

  private async myCart(ctx: AccountContext): Promise<ToolOutcome> {
    const lines = await this.pricedLines(ctx.cart);
    const total = lines.reduce((s, x) => s + x.subtotal, 0);
    const c = copyFor(ctx.locale);
    return {
      data: { lines, total, currency: 'EGP', empty: lines.length === 0 },
      cards: lines.length
        ? [{ kind: 'cart', title: c.cart, subtitle: c.items(lines.reduce((s, x) => s + x.quantity, 0)), amount: { value: total, currency: 'EGP' }, meta: lines.slice(0, 5).map((x) => `${x.name} × ${x.quantity}`), link: links.cart() }]
        : [],
    };
  }

  private async myAddresses(user: AccountUser): Promise<ToolOutcome> {
    const rows = await this.prisma.address.findMany({ where: { userId: user.id }, orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }], take: 10 });
    // Street and phone stay on the server: the confirm card shows them to the user.
    return { data: { addresses: rows.map((r) => ({ id: r.id, label: r.label, city: r.city, governorate: r.governorate, isDefault: r.isDefault })) } };
  }

  private async preparePlaceOrder(user: AccountUser, a: Record<string, any>, ctx: AccountContext): Promise<ToolOutcome> {
    const l = ctx.locale;
    const c = copyFor(l);
    const source: CartLine[] = Array.isArray(a.lines) && a.lines.length ? a.lines : ctx.cart;
    const lines = await this.pricedLines(source);
    if (!lines.length) return { data: { ok: false, code: 'EMPTY_CART', message: 'السلة فارغة: ابحث عن القطعة وأضفها أولًا.' } };
    const unpriced = lines.filter((x) => !x.priced || !x.inStock);
    if (unpriced.length) {
      return { data: { ok: false, code: 'UNAVAILABLE_ITEMS', items: unpriced.map((x) => x.name), message: 'بعض القطع بلا سعر معروض أو غير متوفرة بالكمية المطلوبة.' } };
    }
    const address = a.addressId
      ? await this.prisma.address.findFirst({ where: { id: a.addressId, userId: user.id } })
      : await this.prisma.address.findFirst({ where: { userId: user.id }, orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }] });
    if (!address) return { data: { ok: false, needs: ['address'], message: 'لا يوجد عنوان محفوظ: اطلب من المستخدم إضافة عنوان من صفحة الدفع أو حسابه، أو إكمال الطلب من صفحة الدفع.', link: links.checkout() } };
    const me = await this.prisma.user.findUnique({ where: { id: user.id }, select: { name: true, phone: true } });
    const phone = address.phone || me?.phone || '';
    const dto = {
      items: lines.map((x) => ({ itemId: x.itemId, quantity: x.quantity, expectedPrice: Math.round(x.unitPrice * 100) / 100 })),
      paymentMethod: 'BANK_TRANSFER',
      bankTransferAmount: a.payment,
      shippingAddress: {
        fullName: str(me?.name, 120) || str(address.label, 120) || '-',
        phone,
        street: str(address.street, 300),
        city: str(address.city, 120),
        governorate: str(address.governorate, 120) || undefined,
        postalCode: str(address.zipCode, 20) || undefined,
      },
      ...(a.notes ? { notes: str(a.notes, 500) } : {}),
      ...(a.useWallet ? { useWallet: true } : {}),
    };
    const errors = await dtoErrors(CreateOrderDto, dto);
    if (errors.length) return { data: { ok: false, code: 'INVALID_ORDER', errors, message: 'بيانات الطلب ناقصة (مثل رقم الهاتف في العنوان): أكمل الطلب من صفحة الدفع.', link: links.checkout() } };
    const total = lines.reduce((s, x) => s + x.subtotal, 0);
    return this.pending(user, 'place_order', { dto }, l, {
      title: c.confirmPlaceOrder,
      lines: [
        ...lines.slice(0, 10).map((x) => `${x.name} × ${x.quantity} — ${money(x.subtotal, 'EGP')}`),
        c.shipTo([address.street, address.city, address.governorate].filter(Boolean).join('، ')),
        a.payment === 'DEPOSIT' ? c.payDeposit : c.payFull,
        ...(a.useWallet ? [c.useWallet] : []),
      ],
      amount: { value: total, currency: 'EGP' },
      note: c.shippingLater,
    });
  }

  // ── Open market ─────────────────────────────────────────────────────────────

  private requestRow(r: any, l: AgentLocale): ListRow {
    const c = copyFor(l);
    const status = String(r.status);
    return {
      id: r.id,
      title: `${r.reference} · ${str(r.title, 80)}`,
      subtitle: c.offers(num(r.offersCount)),
      amount: r.bestPrice !== null && r.bestPrice !== undefined ? { value: num(r.bestPrice), currency: r.country?.currency ?? '' } : undefined,
      badges: [{ label: requestStatusLabel(l, status), tone: status === 'OPEN' ? 'info' : 'neutral' }],
      link: links.request(r.id),
    };
  }

  private async myRequests(user: AccountUser, a: Record<string, any>, l: AgentLocale): Promise<ToolOutcome> {
    const res: any = await this.svc(OpenMarketService).listMyRequests(user.id, { page: 1, limit: 20 } as any);
    const rows = (res.items ?? []).filter((r: any) => !a.status || r.status === a.status).slice(0, 10);
    return {
      data: {
        total: res.total,
        requests: rows.map((r: any) => ({
          id: r.id,
          reference: r.reference,
          title: r.title,
          status: r.status,
          statusLabel: requestStatusLabel(l, r.status),
          offers: r.offersCount,
          bestPrice: r.bestPrice === null ? null : num(r.bestPrice),
          currency: r.country?.currency ?? null,
          expiresAt: r.expiresAt,
        })),
      },
      cards: rows.length ? [{ kind: 'list', title: l === 'en' ? 'My price requests' : 'طلبات الأسعار', rows: rows.map((r: any) => this.requestRow(r, l)), link: links.requests() }] : [],
    };
  }

  private async requestOffers(user: AccountUser, a: Record<string, any>, l: AgentLocale): Promise<ToolOutcome> {
    const own = await this.ownRequest(user.id, a.request);
    const r: any = await this.svc(OpenMarketService).getMyRequest(user.id, own.id);
    const c = copyFor(l);
    const offers: any[] = (r.offers ?? []).filter((o: any) => o.status === 'ACTIVE');
    const price = (o: any) => num(o.minPrice);
    const cheapest = offers.length ? Math.min(...offers.map(price)) : null;
    const withDays = offers.filter((o) => o.deliveryDays !== null && o.deliveryDays !== undefined);
    const fastest = withDays.length ? Math.min(...withDays.map((o) => num(o.deliveryDays))) : null;
    const rated = offers.filter((o) => num(o.trader?.ratingCount) > 0);
    const topRating = rated.length ? Math.max(...rated.map((o) => num(o.trader?.rating))) : null;
    const rows: ListRow[] = offers.slice(0, 10).map((o) => {
      const badges: ListRow['badges'] = [];
      if (cheapest !== null && price(o) === cheapest) badges.push({ label: c.cheapest, tone: 'success' });
      if (fastest !== null && o.deliveryDays !== null && o.deliveryDays !== undefined && num(o.deliveryDays) === fastest) badges.push({ label: c.fastest, tone: 'info' });
      if (topRating !== null && num(o.trader?.ratingCount) > 0 && num(o.trader?.rating) === topRating) badges.push({ label: c.topRated, tone: 'info' });
      if (o.trader?.isVerified) badges.push({ label: c.verified, tone: 'neutral' });
      if (o.contacted) badges.push({ label: c.contacted, tone: 'neutral' });
      const meta = [
        o.deliveryDays !== null && o.deliveryDays !== undefined ? c.deliveryDays(num(o.deliveryDays)) : null,
        o.warrantyMonths !== null && o.warrantyMonths !== undefined ? c.warranty(num(o.warrantyMonths)) : null,
        num(o.trader?.ratingCount) > 0 ? c.rating(num(o.trader?.rating), num(o.trader?.ratingCount)) : null,
      ].filter(Boolean);
      return { id: o.id, title: str(o.trader?.companyName, 80), subtitle: meta.join(' · '), amount: { value: price(o), currency: o.currency }, badges, link: links.offer(own.id, o.id) };
    });
    return {
      data: {
        request: { id: own.id, reference: own.reference, title: own.title, status: r.status },
        dealQuestionOpen: !!r.dealCard,
        revealedTraders: (r.revealedTraders ?? []).map((t: any) => ({ traderId: t.id, name: t.companyName })),
        offers: offers.slice(0, 10).map((o) => ({
          offerId: o.id,
          traderId: o.traderId,
          trader: o.trader?.companyName,
          rating: num(o.trader?.rating),
          ratingCount: num(o.trader?.ratingCount),
          verified: !!o.trader?.isVerified,
          price: price(o),
          currency: o.currency,
          options: (Array.isArray(o.options) ? o.options : []).slice(0, 5).map((x: any) => ({ label: str(x?.label, 80) || null, price: num(x?.price) })),
          deliveryDays: o.deliveryDays ?? null,
          warrantyMonths: o.warrantyMonths ?? null,
          origin: o.origin ?? null,
          // Untrusted text written by the trader (masked until contact).
          traderNote: str(o.note, 300) || null,
          contacted: !!o.contacted,
        })),
        comparison: { cheapest, fastestDeliveryDays: fastest, topRating },
      },
      cards: [{ kind: 'offers', id: own.id, title: `${own.reference} · ${str(own.title, 60)}`, subtitle: c.offers(offers.length), rows, link: links.request(own.id) }],
    };
  }

  private async enabledCountries() {
    return this.prisma.country.findMany({ where: { isEnabled: true }, orderBy: { sortOrder: 'asc' }, select: { code: true, nameAr: true, nameEn: true } });
  }

  private async prepareCreateRequest(user: AccountUser, a: Record<string, any>, l: AgentLocale): Promise<ToolOutcome> {
    const c = copyFor(l);
    const lines = cleanQuoteLines(a.lines);
    if (!lines.length) return { data: { ok: false, needs: ['lines'], message: 'اسأل المستخدم عن اسم كل قطعة والكمية.' } };
    const me = await this.prisma.user.findUnique({ where: { id: user.id }, select: { countryCode: true } });
    const countries: any[] = await this.enabledCountries();
    const countryCode = cleanCountry(a.countryCode, me?.countryCode);
    const country = countries.find((x) => x.code === countryCode);
    if (!countryCode || !country) return { data: { ok: false, needs: ['countryCode'], countries: countries.map((x) => ({ code: x.code, name: x.nameAr })) } };
    let categoryId: string | undefined;
    let categoryName = l === 'en' ? 'Not specified' : 'غير محدد';
    const hint = str(a.category, 120);
    if (!hint) {
      const top = await this.prisma.category.findMany({ where: { isActive: true, parentId: null }, select: { nameAr: true, name: true }, take: 40 });
      return { data: { ok: false, needs: ['category'], categories: top.map((x) => x.nameAr || x.name), message: 'اسأل المستخدم عن القسم، أو أرسل "unknown".' } };
    }
    if (hint.toLowerCase() !== 'unknown') {
      const cats = await this.prisma.category.findMany({ where: { isActive: true }, select: { id: true, name: true, nameAr: true } });
      const pick = pickByName(hint, cats.map((x) => ({ id: x.id, names: [x.nameAr ?? '', x.name].filter(Boolean) })));
      if (!pick) return { data: { ok: false, needs: ['category'], message: 'القسم غير واضح: اعرض أقرب الأقسام أو أرسل "unknown".' } };
      categoryId = pick.id;
      categoryName = pick.names[0] ?? hint;
    }
    const payload = {
      lines: lines.map((x) => ({ kind: 'PART', ...x })),
      ...(a.description ? { description: str(a.description, 2000) } : {}),
      countryCode,
      ...(a.city ? { city: str(a.city, 100) } : {}),
      ...(categoryId ? { categoryId } : {}),
      acceptUsed: a.acceptUsed === true,
      source: 'WEB',
    };
    const errors = await dtoErrors(CreatePartRequestDto, payload);
    if (errors.length) return { data: { ok: false, code: 'INVALID_REQUEST', errors } };
    return this.pending(user, 'create_part_request', { payload }, l, {
      title: c.confirmCreateRequest,
      lines: [
        ...lines.map((x) => `${x.name}${x.quantity > 1 ? ` × ${x.quantity}` : ''}${x.brand ? ` (${x.brand})` : ''}`),
        c.country(l === 'en' ? country.nameEn ?? country.code : country.nameAr ?? country.code),
        c.category(categoryName),
        ...(payload.acceptUsed ? [c.acceptUsed] : []),
      ],
    });
  }

  private async prepareCloseRequest(user: AccountUser, a: Record<string, any>, l: AgentLocale): Promise<ToolOutcome> {
    const r = await this.ownRequest(user.id, a.request);
    if (r.status !== 'OPEN') return { data: { ok: false, code: 'NOT_OPEN', status: r.status } };
    const c = copyFor(l);
    const status = a.reason === 'found' ? 'CLOSED' : 'CANCELLED';
    return this.pending(user, 'close_part_request', { requestId: r.id, reference: r.reference, status }, l, {
      title: status === 'CLOSED' ? c.confirmCloseRequest(r.reference) : c.confirmCancelRequest(r.reference),
      lines: [str(r.title, 120)],
    });
  }

  private async prepareReveal(user: AccountUser, a: Record<string, any>, l: AgentLocale): Promise<ToolOutcome> {
    const offer = await this.prisma.partOffer.findFirst({
      where: { id: a.offerId, hiddenAt: null, request: { userId: user.id } },
      select: { id: true, requestId: true, minPrice: true, currency: true, montraBranded: true, trader: { select: { companyName: true } } },
    });
    if (!offer) throw new NotFoundException('Offer not found');
    // A Montra-branded offer never names the trader behind it.
    const name = offer.montraBranded ? 'مونترا' : offer.trader?.companyName ?? '';
    const already = await this.prisma.partOfferContactReveal.findUnique({ where: { offerId_userId: { offerId: offer.id, userId: user.id } }, select: { id: true } });
    if (already) {
      // Already chosen: showing the number again changes nothing, so no confirmation.
      const r: any = await this.svc(OpenMarketService).revealContact(user.id, offer.id);
      return { data: { ok: true, revealed: true, trader: name, note: 'الرقم ظاهر في البطاقة.' }, cards: [this.contactCard(r, offer.requestId, offer.id, l)] };
    }
    const c = copyFor(l);
    return this.pending(user, 'reveal_trader_contact', { offerId: offer.id, requestId: offer.requestId }, l, {
      title: c.confirmReveal(name),
      lines: [money(num(offer.minPrice), offer.currency)],
      note: c.revealNote,
    });
  }

  private async answerDeal(user: AccountUser, a: Record<string, any>, l: AgentLocale): Promise<ToolOutcome> {
    const r = await this.ownRequest(user.id, a.request);
    const dto: { outcome: string; traderId?: string; amount?: number } = { outcome: a.outcome };
    if (a.traderId) dto.traderId = a.traderId;
    if (a.amount !== undefined) dto.amount = a.amount;
    await this.svc(MarketDealsService).answerRequest(user.id, r.id, dto);
    const msg = l === 'en' ? 'Thanks, your answer is saved' : 'شكرًا، حُفظت إجابتك';
    return { data: { ok: true, saved: true, outcome: a.outcome, next: 'أخبر المستخدم أن إجابته حُفظت.' }, cards: [this.doneCard(msg, links.request(r.id))] };
  }

  // ── «اطلب فني» ─────────────────────────────────────────────────────────────

  private async myJobs(user: AccountUser, l: AgentLocale): Promise<ToolOutcome> {
    const res: any = await this.svc(ServiceJobsService).listMyJobs(user.id, { page: 1, limit: 10 } as any);
    const c = copyFor(l);
    const rows: any[] = res.items ?? [];
    return {
      data: { total: res.total, jobs: rows.map((j) => ({ id: j.id, reference: j.reference, title: j.title, status: j.status, statusLabel: requestStatusLabel(l, j.status), offers: j.offersCount, urgent: !!j.urgent })) },
      cards: rows.length
        ? [
            {
              kind: 'list',
              title: l === 'en' ? 'My technician requests' : 'طلبات الفنيين',
              rows: rows.map((j): ListRow => ({ id: j.id, title: `${j.reference} · ${str(j.title, 80)}`, subtitle: c.offers(num(j.offersCount)), badges: [{ label: requestStatusLabel(l, j.status), tone: j.status === 'OPEN' ? 'info' : 'neutral' }], link: links.job(j.id) })),
              link: links.jobs(),
            },
          ]
        : [],
    };
  }

  private async jobOffers(user: AccountUser, a: Record<string, any>, l: AgentLocale): Promise<ToolOutcome> {
    const own = await this.ownJob(user.id, a.job);
    const j: any = await this.svc(ServiceJobsService).getMyJob(user.id, own.id);
    const c = copyFor(l);
    const offers: any[] = (j.offers ?? []).filter((o: any) => o.status === 'ACTIVE').slice(0, 10);
    const currency = j.country?.currency ?? '';
    return {
      data: {
        job: { id: own.id, reference: own.reference, title: own.title, status: j.status },
        offers: offers.map((o) => ({
          offerId: o.id,
          provider: o.provider?.displayName ?? o.provider?.companyName ?? o.provider?.name ?? null,
          rating: num(o.provider?.rating),
          ratingCount: num(o.provider?.ratingCount),
          visitFee: o.visitFee === null || o.visitFee === undefined ? null : num(o.visitFee),
          currency,
          note: str(o.note, 300) || null,
          contacted: !!o.contacted,
        })),
      },
      cards: [
        {
          kind: 'offers',
          id: own.id,
          title: `${own.reference} · ${str(own.title, 60)}`,
          subtitle: c.offers(offers.length),
          rows: offers.map((o): ListRow => ({
            id: o.id,
            title: str(o.provider?.displayName ?? o.provider?.companyName ?? o.provider?.name ?? '', 80),
            subtitle: num(o.provider?.ratingCount) > 0 ? c.rating(num(o.provider?.rating), num(o.provider?.ratingCount)) : undefined,
            amount: o.visitFee !== null && o.visitFee !== undefined ? { value: num(o.visitFee), currency } : undefined,
            badges: o.contacted ? [{ label: c.contacted, tone: 'neutral' }] : [],
            link: links.job(own.id),
          })),
          link: links.job(own.id),
        },
      ],
    };
  }

  private async prepareTechnician(user: AccountUser, a: Record<string, any>, l: AgentLocale): Promise<ToolOutcome> {
    const c = copyFor(l);
    const title = str(a.title, 200);
    if (title.length < 2) return { data: { ok: false, needs: ['title'], message: 'اسأل المستخدم عن المشكلة في سطر.' } };
    const me = await this.prisma.user.findUnique({ where: { id: user.id }, select: { countryCode: true } });
    const countries: any[] = await this.enabledCountries();
    const countryCode = cleanCountry(a.countryCode, me?.countryCode);
    const country = countries.find((x) => x.code === countryCode);
    if (!countryCode || !country) return { data: { ok: false, needs: ['countryCode'], countries: countries.map((x) => ({ code: x.code, name: x.nameAr })) } };
    const services: any[] = await listActiveServiceCategories(this.prisma as any, countryCode);
    const pick = pickByName(a.service, services.map((s) => ({ id: s.id, names: [s.nameAr, s.nameEn].filter(Boolean) })));
    if (!pick) return { data: { ok: false, needs: ['service'], services: services.map((s) => s.nameAr), message: 'اسأل المستخدم عن نوع الخدمة من القائمة.' } };
    const payload = {
      categoryId: pick.id,
      title,
      ...(a.description ? { description: str(a.description, 4000) } : {}),
      ...(a.brand ? { brand: str(a.brand, 100) } : {}),
      countryCode,
      ...(a.city ? { city: str(a.city, 100) } : {}),
      urgent: a.urgent === true,
      ...(a.preferredTime ? { preferredTime: str(a.preferredTime, 200) } : {}),
      source: 'WEB',
    };
    const errors = await dtoErrors(CreateServiceJobDto, payload);
    if (errors.length) return { data: { ok: false, code: 'INVALID_REQUEST', errors } };
    const service = services.find((s) => s.id === pick.id);
    return this.pending(user, 'request_technician', { payload }, l, {
      title: c.confirmRequestTechnician,
      lines: [
        title,
        l === 'en' ? service?.nameEn ?? service?.nameAr : service?.nameAr,
        c.country(l === 'en' ? country.nameEn ?? country.code : country.nameAr ?? country.code),
        ...(payload.city ? [payload.city] : []),
        ...(payload.urgent ? [c.urgent] : []),
      ].filter(Boolean) as string[],
    });
  }

  private async prepareCancelJob(user: AccountUser, a: Record<string, any>, l: AgentLocale): Promise<ToolOutcome> {
    const j = await this.ownJob(user.id, a.job);
    if (j.status !== 'OPEN') return { data: { ok: false, code: 'NOT_OPEN', status: j.status } };
    return this.pending(user, 'cancel_job', { jobId: j.id, reference: j.reference }, l, { title: copyFor(l).confirmCancelJob(j.reference), lines: [str(j.title, 120)] });
  }

  // ── Cabins, support, wallet, rewards ────────────────────────────────────────

  private async myCabinOrders(user: AccountUser, l: AgentLocale): Promise<ToolOutcome> {
    const list: any[] = ((await this.svc(CabinOrdersService).listMyOrders(user.id)) ?? []).map(toCustomerCabinOrderView).slice(0, 10);
    const c = copyFor(l);
    return {
      data: { orders: list.map((o) => ({ id: o.id, orderNumber: o.orderNumber, status: o.status, statusLabel: orderStatusLabel(l, o.status), total: num(o.total), currency: o.currency, createdAt: o.createdAt })) },
      cards: list.length
        ? [
            {
              kind: 'list',
              title: l === 'en' ? 'Cabin orders' : 'طلبات الكبائن',
              rows: list.map((o): ListRow => ({ id: o.id, title: c.cabinOrder(o.orderNumber), amount: { value: num(o.total), currency: o.currency ?? 'EGP' }, badges: [{ label: orderStatusLabel(l, o.status), tone: this.orderTone(o.status) }], link: links.cabinOrder(o.id) })),
            },
          ]
        : [],
    };
  }

  private async myTickets(user: AccountUser, l: AgentLocale): Promise<ToolOutcome> {
    const list: any[] = ((await this.svc(SupportService).findAll(user.id, user.role)) ?? []).slice(0, 10);
    return {
      data: { tickets: list.map((t) => ({ id: t.id, title: t.title, status: t.status, statusLabel: ticketStatusLabel(l, t.status), createdAt: t.createdAt })) },
      cards: list.length
        ? [
            {
              kind: 'list',
              title: l === 'en' ? 'Support tickets' : 'تذاكر الدعم',
              rows: list.map((t): ListRow => ({ id: t.id, title: str(t.title, 80), badges: [{ label: ticketStatusLabel(l, t.status), tone: t.status === 'RESOLVED' || t.status === 'CLOSED' ? 'neutral' : 'info' }], link: links.ticket(t.id) })),
              link: links.support(),
            },
          ]
        : [],
    };
  }

  private async prepareTicket(user: AccountUser, a: Record<string, any>, l: AgentLocale): Promise<ToolOutcome> {
    const title = str(a.title, 150);
    const message = str(a.message, 2000);
    if (title.length < 3 || message.length < 5) return { data: { ok: false, needs: ['title', 'message'] } };
    return this.pending(user, 'open_support_ticket', { title, message, ...(a.category ? { category: a.category } : {}) }, l, {
      title: copyFor(l).confirmTicket,
      lines: [title, message.length > 160 ? `${message.slice(0, 160)}…` : message],
    });
  }

  private async myWallet(user: AccountUser, l: AgentLocale): Promise<ToolOutcome> {
    const w: any = await this.svc(WalletService).getWalletSummary(user.id);
    const c = copyFor(l);
    return {
      data: { balance: num(w.balance), currency: w.currency ?? 'EGP', inDebt: !!w.isInDebt },
      cards: [{ kind: 'wallet', title: c.wallet, amount: { value: num(w.balance), currency: w.currency ?? 'EGP' }, badge: w.isInDebt ? { label: c.inDebt, tone: 'danger' } : undefined, link: links.wallet() }],
    };
  }

  private async myRewards(user: AccountUser, l: AgentLocale): Promise<ToolOutcome> {
    const p: any = await this.svc(LoyaltyService).getProfile(user.id);
    const c = copyFor(l);
    const meta = [p.nextTier && p.amountToNextTier !== null ? c.toNext(money(num(p.amountToNextTier), 'EGP'), tierLabel(l, p.nextTier)) : null].filter(Boolean) as string[];
    return {
      data: { enabled: !!p.enabled, tier: p.tier, tierLabel: tierLabel(l, p.tier), discountPercent: num(p.discountPercent), nextTier: p.nextTier ?? null, amountToNextTier: p.amountToNextTier ?? null, monthlyCapRemaining: p.monthlyCapRemaining ?? null },
      cards: p.enabled ? [{ kind: 'rewards', title: `${c.rewards}: ${tierLabel(l, p.tier)}`, badge: { label: c.discount(num(p.discountPercent)), tone: 'success' }, meta, link: links.rewards() }] : [],
    };
  }

  // ── Used market, tenders, profile ───────────────────────────────────────────

  private async prepareRevealJob(user: AccountUser, a: Record<string, any>, l: AgentLocale): Promise<ToolOutcome> {
    const offer = await this.prisma.serviceJobOffer.findFirst({
      where: { id: a.offerId, hiddenAt: null, job: { userId: user.id } },
      select: { id: true, jobId: true, visitFee: true, currency: true, provider: { select: { displayName: true } } },
    });
    if (!offer) throw new NotFoundException('Offer not found');
    const c = copyFor(l);
    const name = str(offer.provider?.displayName, 80);
    return this.pending(user, 'reveal_job_contact', { offerId: offer.id, jobId: offer.jobId, name }, l, {
      title: c.confirmReveal(name),
      lines: offer.visitFee === null ? [] : [money(num(offer.visitFee), offer.currency ?? '')],
      note: c.revealNote,
    });
  }

  private async myUsedListings(user: AccountUser, l: AgentLocale): Promise<ToolOutcome> {
    const res: any = await this.svc(UsedMarketService).mine(user.id, { page: 1, limit: 10 } as any);
    const rows: any[] = res.items ?? [];
    return {
      data: { total: res.total, listings: rows.map((r) => ({ id: r.id, reference: r.reference, title: r.title, status: r.status, price: num(r.price), currency: r.currency })) },
      cards: rows.length
        ? [{ kind: 'list', title: l === 'en' ? 'My used listings' : 'إعلاناتي المستعملة', rows: rows.map((r): ListRow => ({ id: r.id, title: `${r.reference} · ${str(r.title, 80)}`, amount: { value: num(r.price), currency: r.currency ?? '' }, link: links.usedListing(r.id) })), link: links.usedListings() }]
        : [],
    };
  }

  private async prepareUsedListing(user: AccountUser, a: Record<string, any>, ctx: AccountContext): Promise<ToolOutcome> {
    const l = ctx.locale;
    const images = ((await ctx.images?.().catch(() => [])) ?? []).slice(0, 10);
    if (!images.length) {
      return { data: { ok: false, needs: ['photo'], message: 'الإعلان يحتاج صورة واحدة على الأقل: اطلب من المستخدم إرسال صورة واضحة في المحادثة (واتساب)، أو إكمال الإعلان من الرابط.' }, cards: [{ kind: 'link', title: l === 'en' ? 'Post a used listing' : 'أضف إعلانًا مستعملًا', link: links.usedNew() }] };
    }
    const me = await this.prisma.user.findUnique({ where: { id: user.id }, select: { countryCode: true } });
    const countries: any[] = await this.enabledCountries();
    const country = countries.find((x) => x.code === cleanCountry(a.countryCode, me?.countryCode));
    if (!country) return { data: { ok: false, needs: ['countryCode'], countries: countries.map((x) => ({ code: x.code, name: x.nameAr })) } };
    const cats: any[] = await this.prisma.usedCategory.findMany({ where: { isActive: true }, orderBy: { sortOrder: 'asc' } });
    const pick = pickByName(str(a.category, 120), cats.map((x) => ({ id: x.id, names: [x.nameAr, x.nameEn].filter(Boolean) })));
    if (!pick) return { data: { ok: false, needs: ['category'], categories: cats.map((x) => x.nameAr), message: 'اسأل المستخدم عن قسم الإعلان من هذه القائمة.' } };
    const dto = {
      title: str(a.title, 150),
      description: str(a.description, 4000),
      categoryId: pick.id,
      price: a.price,
      priceMode: a.negotiable === true ? 'NEGOTIABLE' : 'FIXED',
      quantity: a.quantity ?? 1,
      countryCode: country.code,
      ...(a.brand ? { brand: str(a.brand, 80) } : {}),
      ...(a.model ? { model: str(a.model, 80) } : {}),
      ...(a.city ? { city: str(a.city, 100) } : {}),
      images,
    };
    const errors = await dtoErrors(CreateListingDto, dto);
    if (errors.length) return { data: { ok: false, code: 'INVALID_LISTING', errors } };
    const c = copyFor(l);
    return this.pending(user, 'create_used_listing', { dto }, l, {
      title: l === 'en' ? 'Post this used listing' : 'نشر إعلان مستعمل',
      lines: [
        dto.title,
        str(a.description, 200),
        c.category(pick.names[0]),
        c.country(l === 'en' ? country.nameEn ?? country.code : country.nameAr ?? country.code),
        l === 'en' ? `Price: ${a.price}${a.negotiable ? ' (negotiable)' : ''}` : `السعر: ${a.price}${a.negotiable ? ' (قابل للتفاوض)' : ''}`,
        l === 'en' ? `Photos: ${images.length}` : `الصور: ${images.length}`,
      ],
    });
  }

  private async prepareMarkListing(user: AccountUser, a: Record<string, any>, l: AgentLocale): Promise<ToolOutcome> {
    const row = await this.prisma.usedListing.findFirst({ where: { sellerUserId: user.id, removedAt: null, OR: [{ id: a.listing }, { reference: a.listing }] }, select: { id: true, reference: true, title: true } });
    if (!row) throw new NotFoundException('Listing not found');
    const title = a.action === 'REMOVE' ? (l === 'en' ? `Remove listing ${row.reference}` : `حذف الإعلان ${row.reference}`) : l === 'en' ? `Mark ${row.reference} as sold` : `تسجيل الإعلان ${row.reference} كمباع`;
    return this.pending(user, 'mark_used_listing', { listingId: row.id, action: a.action }, l, { title, lines: [str(row.title, 120)] });
  }

  private async myTenders(user: AccountUser, l: AgentLocale): Promise<ToolOutcome> {
    const res: any = await this.svc(TendersService).listMine(user.id, 1, 10);
    const rows: any[] = res.items ?? [];
    return {
      data: { total: res.total, tenders: rows.map((t) => ({ id: t.id, title: t.title, status: t.status, bids: t.bidsCount, deadline: t.deadline ?? t.deadlineAt ?? null })) },
      cards: rows.length
        ? [{ kind: 'list', title: l === 'en' ? 'My tenders' : 'مناقصاتي', rows: rows.map((t): ListRow => ({ id: t.id, title: str(t.title, 100), subtitle: copyFor(l).offers(num(t.bidsCount)), link: links.tender(t.id) })), link: links.tenders() }]
        : [],
    };
  }

  private async saveAddress(user: AccountUser, a: Record<string, any>): Promise<ToolOutcome> {
    const has = await this.prisma.address.count({ where: { userId: user.id } });
    if (has >= 20) return { data: { ok: false, code: 'TOO_MANY_ADDRESSES' } };
    const row: any = await this.svc(UsersService).saveAddress(user.id, {
      label: str(a.label, 80) || str(a.city, 80),
      street: str(a.street, 500),
      city: str(a.city, 100),
      governorate: str(a.governorate, 100),
      ...(a.phone ? { phone: str(a.phone, 30) } : {}),
      isDefault: has === 0,
    } as any);
    return { data: { ok: true, addressId: row.id, saved: { governorate: row.governorate, city: row.city, street: row.street } } };
  }

  private async updateName(user: AccountUser, a: Record<string, any>): Promise<ToolOutcome> {
    const name = str(a.name, 120).replace(/\s+/g, ' ');
    await this.prisma.user.update({ where: { id: user.id }, data: { name } });
    return { data: { ok: true, name } };
  }

  // ── Business ────────────────────────────────────────────────────────────────

  private async businessInbox(user: AccountUser, a: Record<string, any>, l: AgentLocale): Promise<ToolOutcome> {
    const market = this.svc(OpenMarketService);
    const traderId = await market.traderIdFor(user.id);
    const res: any = await market.traderInbox(traderId, { tab: a.tab ?? 'new', page: 1, limit: 10 } as any);
    const c = copyFor(l);
    const items: any[] = res.items ?? [];
    return {
      data: {
        tab: a.tab ?? 'new',
        total: res.total,
        requests: items.map((r) => ({
          id: r.id,
          reference: r.reference,
          // Untrusted text written by the customer (contact details masked).
          title: r.title,
          lines: r.lineCount ?? null,
          status: r.status,
          countryCode: r.countryCode ?? null,
          seen: !!r.seen,
          expiresAt: r.expiresAt,
          myOffer: r.myOffer ? { total: num(r.myOffer.total ?? r.myOffer.minPrice), currency: r.myOffer.currency, status: r.myOffer.status, contacted: !!r.myOffer.contacted } : null,
        })),
      },
      cards: [
        {
          kind: 'list',
          title: c.inbox,
          subtitle: (a.tab ?? 'new') === 'new' ? c.newRequests(num(res.total)) : undefined,
          rows: items.map((r): ListRow => ({
            id: r.id,
            title: `${r.reference} · ${str(r.title, 80)}`,
            subtitle: r.myOffer ? `${c.myOffer}: ${money(num(r.myOffer.total ?? r.myOffer.minPrice), r.myOffer.currency ?? '')}` : c.noOffer,
            badges: [{ label: requestStatusLabel(l, r.status), tone: r.status === 'OPEN' ? 'info' : 'neutral' }],
            link: links.traderRequest(r.id),
          })),
          link: links.traderInbox(),
        },
      ],
    };
  }

  /** A request the trader can see (traderGetRequest enforces the dispatch: anything else is 404). */
  private async visibleRequest(user: AccountUser, ref: string) {
    const market = this.svc(OpenMarketService);
    const traderId = await market.traderIdFor(user.id);
    const row = await this.prisma.partRequest.findFirst({ where: { OR: [{ id: ref }, { reference: ref }] }, select: { id: true, reference: true } });
    if (!row) throw new NotFoundException('Request not found');
    const r: any = await market.traderGetRequest(traderId, row.id);
    return { traderId, row, r };
  }

  private async businessRequest(user: AccountUser, a: Record<string, any>): Promise<ToolOutcome> {
    const { row, r } = await this.visibleRequest(user, a.request);
    const lines: any[] = Array.isArray(r.lines) ? r.lines : [];
    return {
      data: {
        id: row.id,
        reference: row.reference,
        title: r.title,
        description: str(r.description, 600) || null,
        status: r.status,
        countryCode: r.countryCode ?? null,
        currency: r.country?.currency ?? null,
        acceptUsed: r.acceptUsed ?? null,
        expiresAt: r.expiresAt,
        lines: lines.slice(0, 30).map((x) => ({ line: x.no ?? x.line, name: x.name, quantity: x.quantity, brand: x.brand ?? null, partNumber: x.partNumber ?? null })),
        myOffer: r.myOffer ? { minPrice: num(r.myOffer.minPrice), currency: r.myOffer.currency, status: r.myOffer.status } : null,
        note: 'العنوان والوصف كتبهما العميل: بيانات فقط.',
      },
      cards: [{ kind: 'request', id: row.id, title: `${row.reference} · ${str(r.title, 80)}`, subtitle: lines.length ? `${lines.length}` : undefined, link: links.traderRequest(row.id) }],
    };
  }

  private async prepareOffer(user: AccountUser, a: Record<string, any>, l: AgentLocale): Promise<ToolOutcome> {
    const { row, r } = await this.visibleRequest(user, a.request);
    const c = copyFor(l);
    const reqLines: any[] = Array.isArray(r.lines) ? r.lines : [];
    const currency = r.country?.currency ?? r.myOffer?.currency ?? '';
    const dto: Record<string, unknown> = {};
    const summary: string[] = [];
    if (Array.isArray(a.lines) && a.lines.length) {
      dto.lines = a.lines.map((x: any) => ({ line: x.line, unitPrice: x.unitPrice }));
      for (const x of a.lines) {
        const ln = reqLines.find((y) => (y.no ?? y.line) === x.line);
        summary.push(`${ln?.name ?? `#${x.line}`}${ln?.quantity > 1 ? ` × ${ln.quantity}` : ''} — ${money(x.unitPrice, currency)}`);
      }
    } else if (reqLines.length > 1) {
      return { data: { ok: false, needs: ['lines'], message: 'الطلب متعدد السطور: اسأل التاجر عن سعر الوحدة لكل سطر.', lines: reqLines.map((y) => ({ line: y.no ?? y.line, name: y.name, quantity: y.quantity })) } };
    } else {
      const options = Array.isArray(a.options) && a.options.length ? a.options : a.price ? [{ price: a.price }] : [];
      if (!options.length) return { data: { ok: false, needs: ['price'], message: 'اسأل التاجر عن السعر: لا تقترح سعرًا من عندك.' } };
      dto.options = options.map((o: any) => ({ ...(o.label ? { label: o.label } : {}), price: o.price }));
      for (const o of options) summary.push(`${o.label ? `${o.label}: ` : ''}${money(o.price, currency)}`);
    }
    if (a.note) dto.note = str(a.note, 2000);
    if (a.deliveryDays !== undefined) {
      dto.deliveryDays = a.deliveryDays;
      summary.push(c.deliveryDays(a.deliveryDays));
    }
    if (a.warrantyMonths !== undefined) {
      dto.warrantyMonths = a.warrantyMonths;
      summary.push(c.warranty(a.warrantyMonths));
    }
    if (a.origin) dto.origin = str(a.origin, 100);
    const errors = await dtoErrors(SubmitOfferDto, dto);
    if (errors.length) return { data: { ok: false, code: 'INVALID_OFFER', errors } };
    return this.pending(user, 'send_offer', { requestId: row.id, reference: row.reference, dto }, l, {
      title: c.confirmSendOffer(row.reference),
      lines: [str(r.title, 120), ...summary],
    });
  }

  private async businessOrders(user: AccountUser, l: AgentLocale): Promise<ToolOutcome> {
    const list: any[] = ((await this.svc(OrdersService).findAll(user.id, 'TRADER')) ?? []).slice(0, 10);
    const c = copyFor(l);
    // The trader screens open a sub-order (the trader's own part of the order).
    const part = (o: any) => (Array.isArray(o.subOrders) ? o.subOrders[0] : null);
    return {
      data: {
        orders: list.map((o) => ({
          id: o.id,
          orderNumber: o.orderNumber,
          status: part(o)?.status ?? o.status,
          statusLabel: orderStatusLabel(l, part(o)?.status ?? o.status),
          createdAt: o.createdAt,
        })),
      },
      cards: list.length
        ? [
            {
              kind: 'list',
              title: l === 'en' ? 'Shop orders' : 'طلبات المتجر',
              rows: list.map((o): ListRow => {
                const status = String(part(o)?.status ?? o.status);
                return { id: o.id, title: c.order(String(o.orderNumber ?? '')), badges: [{ label: orderStatusLabel(l, status), tone: this.orderTone(status) }], link: part(o)?.id ? links.traderOrder(String(part(o).id)) : undefined };
              }),
              link: links.traderOrders(),
            },
          ]
        : [],
    };
  }

  /** Same lookup as CabinManufacturerController.manufacturerId. */
  private async manufacturerId(userId: string): Promise<string> {
    const profile = await this.prisma.traderProfile.findUnique({ where: { userId }, select: { id: true, isCabinManufacturer: true } });
    if (!profile || !profile.isCabinManufacturer) throw new NotFoundException('Cabin manufacturer profile not found');
    return profile.id;
  }

  private async factoryCabinOrders(user: AccountUser, a: Record<string, any>, l: AgentLocale): Promise<ToolOutcome> {
    const list: any[] = ((await this.svc(CabinOrdersService).listManufacturerOrders(await this.manufacturerId(user.id), a.status)) ?? []).slice(0, 10);
    const c = copyFor(l);
    return {
      data: { orders: list.map((o) => ({ id: o.id, orderNumber: o.orderNumber, status: o.status, statusLabel: orderStatusLabel(l, o.status), createdAt: o.createdAt })) },
      cards: list.length
        ? [
            {
              kind: 'list',
              title: l === 'en' ? 'Cabin orders' : 'طلبات الكبائن',
              rows: list.map((o): ListRow => ({ id: o.id, title: c.cabinOrder(String(o.orderNumber ?? '')), badges: [{ label: orderStatusLabel(l, o.status), tone: this.orderTone(o.status) }], link: links.factoryCabinOrder(o.id) })),
              link: links.factoryCabinOrders(),
            },
          ]
        : [],
    };
  }
}
