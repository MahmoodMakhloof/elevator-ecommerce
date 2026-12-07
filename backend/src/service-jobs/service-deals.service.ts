import { HttpException, HttpStatus, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { t } from '../i18n/i18n';
import { ProvidersService } from '../providers/providers.service';
import { roundMoney } from '../providers/providers.common';
import { DEAL_MAX_ASKS, ServiceDealAnswer, dealAnswerProblem, dealKpis, hiredProvider, keptPrice, nextAskAt } from './deal-policy';
import type { AnswerDealDto } from './dto/contracts.dto';
import { quietCountryCodes } from '../common/quiet-countries.util';
import { track } from '../analytics/track';
import { CloseDealInput, closeDealAnswer } from './job-close-policy';

const DEAL_SELECT = {
  id: true,
  userId: true,
  jobId: true,
  revealId: true,
  providerId: true,
  answer: true,
  price: true,
  currency: true,
  note: true,
  asks: true,
  askedAt: true,
  answeredAt: true,
  countryCode: true,
} satisfies Prisma.ServiceDealSelect;

type DealRow = Prisma.ServiceDealGetPayload<{ select: typeof DEAL_SELECT }>;

/**
 * «اتفقت مع مين؟ بكام؟» for service jobs and profile contacts (deal-policy.ts).
 * Rows are created on the first reveal (ProvidersService.trackDeal); the
 * scheduler asks ~24 h later; the customer answers from the job / profile page
 * (or proactively). Answers feed trust badges and the admin KPIs.
 */
@Injectable()
export class ServiceDealsService {
  private readonly logger = new Logger(ServiceDealsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly providers: ProvidersService,
  ) {}

  private view(d: DealRow | null, options: Array<{ id: string; displayName: string; logo: string | null }>) {
    return {
      id: d?.id ?? null,
      answer: d?.answer ?? null,
      providerId: d?.providerId ?? null,
      price: d?.price != null ? Number(d.price) : null,
      currency: d?.currency ?? null,
      note: d?.note ?? null,
      asked: !!d?.askedAt,
      answeredAt: d?.answeredAt ?? null,
      /** Show the question: asked (or contacted at least one provider) and not finally answered. */
      pending: !!d && (!d.answer || d.answer === 'NOT_YET'),
      /** HIRED: pick one of these (the providers I contacted). */
      options,
    };
  }

  /** The providers the customer revealed on a job. */
  private async jobOptions(userId: string, jobId: string) {
    const reveals = await this.prisma.serviceContactReveal.findMany({
      where: { userId, jobId },
      select: { provider: { select: { id: true, displayName: true, logo: true } } },
    });
    const seen = new Map<string, { id: string; displayName: string; logo: string | null }>();
    for (const r of reveals) seen.set(r.provider.id, r.provider);
    return [...seen.values()];
  }

  /** Deal state for a job page (null when no provider was contacted yet). */
  async forJob(userId: string, jobId: string) {
    const options = await this.jobOptions(userId, jobId);
    if (!options.length) return null;
    const d = await this.prisma.serviceDeal.findUnique({ where: { jobId }, select: DEAL_SELECT });
    return this.view(d && d.userId === userId ? d : null, options);
  }

  /** Deal state for a profile contact (my latest contact with that provider). */
  async forProfile(userId: string, providerId: string) {
    const reveal = await this.prisma.serviceContactReveal.findFirst({ where: { userId, providerId, jobId: null, offerId: null }, orderBy: { createdAt: 'desc' }, select: { id: true } });
    if (!reveal) return null;
    const [d, p] = await Promise.all([
      this.prisma.serviceDeal.findUnique({ where: { revealId: reveal.id }, select: DEAL_SELECT }),
      this.prisma.serviceProviderProfile.findUnique({ where: { id: providerId }, select: { id: true, displayName: true, logo: true } }),
    ]);
    return { revealId: reveal.id, ...this.view(d, p ? [p] : []) };
  }

  /** Questions waiting for my answer (both apps show them as cards). */
  async pending(userId: string) {
    const rows = await this.prisma.serviceDeal.findMany({
      where: { userId, askedAt: { not: null }, OR: [{ answer: null }, { answer: 'NOT_YET' }] },
      orderBy: { askedAt: 'desc' },
      take: 20,
      select: DEAL_SELECT,
    });
    const jobIds = rows.map((r) => r.jobId).filter(Boolean) as string[];
    const jobs = jobIds.length ? await this.prisma.serviceJob.findMany({ where: { id: { in: jobIds } }, select: { id: true, title: true, reference: true } }) : [];
    const byJob = new Map(jobs.map((j) => [j.id, j]));
    const items = [];
    for (const r of rows) {
      if (r.jobId) {
        const options = await this.jobOptions(userId, r.jobId);
        items.push({ kind: 'JOB', job: byJob.get(r.jobId) ?? null, ...this.view(r, options) });
      } else if (r.revealId && r.providerId) {
        const p = await this.prisma.serviceProviderProfile.findUnique({ where: { id: r.providerId }, select: { id: true, displayName: true, logo: true } });
        items.push({ kind: 'PROFILE', revealId: r.revealId, ...this.view(r, p ? [p] : []) });
      }
    }
    return { items };
  }

  async answerForJob(userId: string, jobId: string, dto: AnswerDealDto, now = new Date()) {
    const job = await this.prisma.serviceJob.findFirst({ where: { id: jobId, userId }, select: { id: true, countryCode: true, country: { select: { currency: true, currencyDecimals: true } } } });
    if (!job) throw new NotFoundException('Job not found');
    const options = await this.jobOptions(userId, jobId);
    if (!options.length) throw new HttpException({ statusCode: 409, code: 'DEAL_NO_CONTACT', message: 'Contact a provider first' }, HttpStatus.CONFLICT);
    let d = await this.prisma.serviceDeal.findUnique({ where: { jobId }, select: DEAL_SELECT });
    if (!d) {
      await this.providers.trackDeal({ userId, jobId, countryCode: job.countryCode }, now);
      d = await this.prisma.serviceDeal.findUniqueOrThrow({ where: { jobId }, select: DEAL_SELECT });
    }
    await this.apply(d, dto, options.map((o) => o.id), job.country, now);
    return this.forJob(userId, jobId);
  }

  async answerForReveal(userId: string, revealId: string, dto: AnswerDealDto, now = new Date()) {
    const reveal = await this.prisma.serviceContactReveal.findFirst({
      where: { id: revealId, userId },
      select: { id: true, jobId: true, providerId: true, provider: { select: { country: { select: { currency: true, currencyDecimals: true } } } } },
    });
    if (!reveal) throw new NotFoundException('Contact not found');
    // A reveal on a job: the job's single deal.
    if (reveal.jobId) return this.answerForJob(userId, reveal.jobId, dto, now);
    let d = await this.prisma.serviceDeal.findUnique({ where: { revealId }, select: DEAL_SELECT });
    if (!d) {
      await this.providers.trackDeal({ userId, revealId, providerId: reveal.providerId, countryCode: null }, now);
      d = await this.prisma.serviceDeal.findUniqueOrThrow({ where: { revealId }, select: DEAL_SELECT });
    }
    await this.apply(d, dto, [reveal.providerId], reveal.provider.country, now);
    return this.forProfile(userId, reveal.providerId);
  }

  private async apply(d: DealRow, dto: AnswerDealDto, contacted: string[], currency: { currency: string; currencyDecimals: number }, now: Date) {
    const problem = dealAnswerProblem(dto, contacted);
    if (problem) throw new HttpException({ statusCode: 400, code: `DEAL_${problem}`, message: `Invalid answer: ${problem}` }, HttpStatus.BAD_REQUEST);
    const answer = dto.answer as ServiceDealAnswer;
    const hired = hiredProvider(dto, contacted);
    const price = keptPrice(answer, dto.price);
    const before = d.providerId;
    await this.prisma.serviceDeal.update({
      where: { id: d.id },
      data: {
        answer,
        // Profile contact: the provider stays; job: the hired one (null otherwise).
        providerId: d.revealId ? before : hired,
        price: price != null ? roundMoney(price, currency.currencyDecimals) : null,
        currency: price != null ? currency.currency : null,
        note: dto.note ?? null,
        answeredAt: now,
        nextAskAt: nextAskAt(answer, Math.max(d.asks, 1), now),
      },
    });
    const refId = d.jobId ?? d.revealId;
    track('deal.answered', { userId: d.userId, countryCode: d.countryCode, props: { market: 'SERVICES', outcome: answer, hasAmount: price != null, refId } });
    if (answer === 'HIRED' && d.jobId) track('services.provider_hired', { userId: d.userId, countryCode: d.countryCode, props: { jobId: d.jobId, refId: hired ?? undefined } });
    const touched = new Set([before, d.revealId ? before : hired].filter(Boolean) as string[]);
    for (const id of touched) await this.providers.refreshBadges(id, now).catch(() => undefined);
  }

  /**
   * The deal answer given when the customer closes a job («وجدت فنيًا»): a
   * provider who sent an offer on it (HIRED) or someone outside Montra
   * (HIRED_ELSEWHERE), with an optional price. Upserts the job's single deal
   * row, so the later «اتفقت مع مين؟» question is not asked again.
   */
  async recordAtClose(userId: string, jobId: string, input: CloseDealInput | null | undefined, now = new Date(), opts: { dryRun?: boolean } = {}) {
    const job = await this.prisma.serviceJob.findFirst({
      where: { id: jobId, userId },
      select: { id: true, countryCode: true, country: { select: { currency: true, currencyDecimals: true } }, offers: { select: { providerId: true } } },
    });
    if (!job) throw new NotFoundException('Job not found');
    const clean = closeDealAnswer(input, job.offers.map((o) => o.providerId));
    if (clean.ok === false) {
      const locale = (await this.prisma.user.findUnique({ where: { id: userId }, select: { locale: true } }))?.locale ?? 'ar';
      throw new HttpException(
        { statusCode: 400, code: `DEAL_${clean.code}`, message: clean.code === 'PROVIDER_NOT_OFFERED' ? t(locale, 'services.job.err.dealProvider') : `Invalid answer: ${clean.code}` },
        HttpStatus.BAD_REQUEST,
      );
    }
    if (!clean.answer || opts.dryRun) return null;
    const price = clean.price != null ? roundMoney(clean.price, job.country.currencyDecimals) : null;
    const data = {
      answer: clean.answer,
      providerId: clean.providerId,
      price,
      currency: price != null ? job.country.currency : null,
      answeredAt: now,
      nextAskAt: null,
    };
    const before = await this.prisma.serviceDeal.findUnique({ where: { jobId }, select: { providerId: true } });
    await this.prisma.serviceDeal.upsert({
      where: { jobId },
      create: { userId, jobId, countryCode: job.countryCode, ...data },
      update: data,
    });
    track('deal.answered', { userId, countryCode: job.countryCode, props: { market: 'SERVICES', outcome: clean.answer, hasAmount: price != null, refId: jobId } });
    if (clean.answer === 'HIRED') track('services.provider_hired', { userId, countryCode: job.countryCode, props: { jobId, refId: clean.providerId ?? undefined } });
    for (const id of new Set([before?.providerId, clean.providerId].filter(Boolean) as string[])) {
      await this.providers.refreshBadges(id, now).catch(() => undefined);
    }
    return { answer: clean.answer, providerId: clean.providerId, price, currency: data.currency };
  }

  /** Scheduler: ask due rows (claimed with a conditional update: never twice). */
  async askDue(now = new Date()) {
    const quiet = await quietCountryCodes(this.prisma, now);
    const due = await this.prisma.serviceDeal.findMany({
      where: {
        nextAskAt: { lte: now },
        asks: { lt: DEAL_MAX_ASKS },
        AND: [
          { OR: [{ answer: null }, { answer: 'NOT_YET' }] },
          // Quiet hours in the deal's country: asked in the morning.
          ...(quiet.length ? [{ OR: [{ countryCode: null }, { countryCode: { notIn: quiet } }] }] : []),
        ],
      },
      take: 200,
      orderBy: { nextAskAt: 'asc' },
      select: { ...DEAL_SELECT, nextAskAt: true },
    });
    let sent = 0;
    for (const d of due) {
      const claimed = await this.prisma.serviceDeal.updateMany({ where: { id: d.id, nextAskAt: d.nextAskAt, asks: d.asks }, data: { asks: { increment: 1 }, askedAt: now, nextAskAt: null } });
      if (claimed.count !== 1) continue;
      try {
        const u = await this.prisma.user.findUnique({ where: { id: d.userId }, select: { locale: true } });
        const locale = u?.locale ?? 'ar';
        if (d.jobId) {
          const job = await this.prisma.serviceJob.findUnique({ where: { id: d.jobId }, select: { title: true, reference: true, hiddenAt: true } });
          if (!job || job.hiddenAt) continue;
          await this.notifications.create({
            userId: d.userId,
            type: 'SERVICE_REQUEST_UPDATED',
            title: t(locale, 'services.deal.title'),
            message: t(locale, 'services.deal.body', { title: job.title }),
            link: `/technicians/jobs/${d.jobId}?deal=1`,
            metadata: { kind: 'SERVICE_DEAL', serviceJobId: d.jobId, reference: job.reference },
          });
        } else if (d.providerId) {
          const p = await this.prisma.serviceProviderProfile.findUnique({ where: { id: d.providerId }, select: { displayName: true } });
          await this.notifications.create({
            userId: d.userId,
            type: 'SERVICE_REQUEST_UPDATED',
            title: t(locale, 'services.dealProfile.title', { name: p?.displayName ?? '' }),
            message: t(locale, 'services.dealProfile.body'),
            link: `/technicians/${d.providerId}?deal=1`,
            metadata: { kind: 'SERVICE_DEAL', serviceProviderId: d.providerId },
          });
        }
        sent++;
      } catch (err) {
        this.logger.warn(`Deal question failed: ${(err as Error).message}`);
      }
    }
    return sent;
  }

  /** Admin KPIs over deals created in a period. */
  async kpis(q: { from: Date; to: Date; countryCode?: string }) {
    const rows = await this.prisma.serviceDeal.findMany({
      where: {
        createdAt: { gte: q.from, lte: q.to },
        ...(q.countryCode ? { countryCode: q.countryCode } : {}),
      },
      select: { answer: true, asks: true, price: true, currency: true },
      take: 50_000,
    });
    return dealKpis(rows.map((r) => ({ answer: r.answer, asks: r.asks, price: r.price != null ? Number(r.price) : null, currency: r.currency })));
  }
}
