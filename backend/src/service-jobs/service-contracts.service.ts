import { BadRequestException, ConflictException, HttpException, HttpStatus, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { GeoService } from '../geo/geo.service';
import { t } from '../i18n/i18n';
import type { MessageKey } from '../i18n/messages/ar';
import { parsePhone, waLink } from '../common/phone/international-phone';
import { bestPhone } from '../open-market/open-market.util';
import { quietCountryCodes } from '../common/quiet-countries.util';
import { foreignMedia, mediaBases } from '../open-market/media-url';
import { ProvidersService } from '../providers/providers.service';
import { isUniqueViolation, newReference, readProviderSettings, roundMoney } from '../providers/providers.common';
import {
  CONTRACT_LIMITS,
  ContractActor,
  ContractStatus,
  DAY_MS,
  VisitStatus,
  billingFor,
  buildVisitSchedule,
  canLogVisit,
  canProposeRenewal,
  cancelDecision,
  cleanIssues,
  contractEndDate,
  contractTermsProblem,
  contractTransition,
  contractValue,
  partRequestDraft,
  readIssues,
  visitSummary,
  visitTransition,
} from './contract-policy';
import {
  AdminContractsQueryDto,
  ContractListQueryDto,
  LogVisitDto,
  ProposeContractDto,
  RenewContractDto,
} from './dto/contracts.dto';
import { readRegistryNumber } from '../settings/settings-reader';
import { isContractCategory } from './job-close-policy';
import { dayStart as dayStartOf } from './contract-policy';

/** New proposals one provider may send per rolling day (anti-spam): admin setting services.contractProposalsPerDay. */
const PROPOSALS_PER_DAY_KEY = 'services.contractProposalsPerDay';
const num = (v: unknown) => (v == null ? null : Number((v as { toString(): string }).toString()));

const PROVIDER_CARD = {
  id: true,
  kind: true,
  displayName: true,
  logo: true,
  rating: true,
  ratingCount: true,
  userId: true,
  countryCode: true,
  user: { select: { loginPhone: true, phone: true, whatsappPhone: true, locale: true } },
} satisfies Prisma.ServiceProviderProfileSelect;

const CONTRACT_INCLUDE = {
  provider: { select: PROVIDER_CARD },
  visits: { orderBy: { seq: 'asc' } },
} satisfies Prisma.ServiceContractInclude;

type ContractRow = Prisma.ServiceContractGetPayload<{ include: typeof CONTRACT_INCLUDE }>;
type Viewer = 'customer' | 'provider' | 'admin';

/**
 * Maintenance contracts (عقود الصيانة): a verified provider proposes, the
 * customer accepts in-app, the visit schedule is generated, the provider logs
 * visits (notes, photos, issues → part-request draft), the customer confirms
 * them; reminders, renewal and cancel rules (contract-policy.ts). Money stays
 * off-platform: the agreed monthly price is recorded only (billing flag for later).
 */
@Injectable()
export class ServiceContractsService {
  private readonly logger = new Logger(ServiceContractsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly geo: GeoService,
    private readonly providers: ProvidersService,
  ) {}

  private error(status: HttpStatus, code: string, message: string, extra: Record<string, unknown> = {}) {
    return new HttpException({ statusCode: status, code, message, ...extra }, status);
  }

  // ── views ─────────────────────────────────────────────────────────────────

  private async customerCard(customerId: string) {
    const u = await this.prisma.user.findUnique({ where: { id: customerId }, select: { name: true, loginPhone: true, phone: true, whatsappPhone: true, proCompanyName: true } });
    if (!u) return null;
    const phone = bestPhone(u.loginPhone, u.phone);
    const whatsapp = bestPhone(u.whatsappPhone, u.loginPhone, u.phone);
    return { name: u.proCompanyName || u.name || null, phone, whatsapp, whatsappUrl: whatsapp ? waLink(whatsapp) : null };
  }

  private providerContact(p: ContractRow['provider']) {
    const phone = bestPhone(p.user?.loginPhone, p.user?.phone);
    const whatsapp = bestPhone(p.user?.whatsappPhone, p.user?.loginPhone, p.user?.phone);
    return { phone, whatsapp, whatsappUrl: whatsapp ? waLink(whatsapp) : null };
  }

  private async view(c: ContractRow, viewer: Viewer, now = new Date(), withVisits = true) {
    const status = c.status as ContractStatus;
    const visits = c.visits.map((v) => ({ ...v, status: v.status as VisitStatus }));
    const summary = visitSummary(visits, now);
    const actor: ContractActor = viewer === 'customer' ? 'CUSTOMER' : viewer === 'provider' ? 'PROVIDER' : 'ADMIN';
    const engaged = ['ACTIVE', 'COMPLETED', 'CANCELLED'].includes(status) && !!c.acceptedAt;
    const { user: _u, userId: _uid, ...provider } = c.provider;
    const monthlyPrice = num(c.monthlyPrice) ?? 0;
    const place = { countryCode: c.countryCode, regionId: c.regionId, city: c.city, reference: c.reference, brand: c.brand };
    return {
      id: c.id,
      reference: c.reference,
      status,
      provider,
      jobId: c.jobId,
      renewalOfId: c.renewalOfId,
      elevatorsCount: c.elevatorsCount,
      buildingAddress: c.buildingAddress,
      brand: c.brand,
      countryCode: c.countryCode,
      regionId: c.regionId,
      city: c.city,
      monthlyPrice,
      currency: c.currency,
      currencyDecimals: c.currencyDecimals,
      totalValue: contractValue(monthlyPrice, c.months, c.currencyDecimals),
      visitsPerMonth: c.visitsPerMonth,
      months: c.months,
      startDate: c.startDate,
      endDate: c.endDate,
      terms: c.terms,
      billing: c.billing,
      createdAt: c.createdAt,
      acceptedAt: c.acceptedAt,
      declinedAt: c.declinedAt,
      declineReason: c.declineReason,
      withdrawnAt: c.withdrawnAt,
      expiredAt: c.expiredAt,
      completedAt: c.completedAt,
      cancelledAt: c.cancelledAt,
      cancelledBy: c.cancelledBy,
      cancelReason: c.cancelReason,
      proposalExpiresAt: status === 'PROPOSED' ? new Date(c.createdAt.getTime() + CONTRACT_LIMITS.proposalTtlDays * DAY_MS) : null,
      summary,
      visits: withVisits
        ? visits.map((v) => {
            const issues = readIssues(v.issues);
            return {
              id: v.id,
              seq: v.seq,
              dueDate: v.dueDate,
              status: v.status,
              visitedAt: v.visitedAt,
              notes: v.notes,
              photos: Array.isArray(v.photos) ? (v.photos as string[]) : [],
              issues: issues.map((i, index) => ({
                ...i,
                index,
                // The customer posts it to the open market (POST /market/requests), then links it.
                partRequestDraft: viewer === 'customer' && i.needsPart && !i.partRequestId ? partRequestDraft(i, place) : null,
              })),
              loggedAt: v.loggedAt,
              confirmedAt: v.confirmedAt,
              confirmedBy: v.confirmedBy,
              disputeNote: v.disputeNote,
              canLog: viewer === 'provider' && status === 'ACTIVE' && canLogVisit(v, now, now) === 'OK',
              canConfirm: viewer === 'customer' && !!visitTransition(v.status, 'CONFIRM'),
            };
          })
        : undefined,
      /** Each side's contact once the contract was accepted. */
      customerContact: viewer !== 'customer' && engaged ? await this.customerCard(c.customerId) : null,
      providerContact: viewer !== 'provider' && engaged ? this.providerContact(c.provider) : null,
      can: {
        accept: !!contractTransition(status, 'ACCEPT', actor),
        decline: !!contractTransition(status, 'DECLINE', actor),
        withdraw: !!contractTransition(status, 'WITHDRAW', actor),
        cancel: !!contractTransition(status, 'CANCEL', actor),
        renew: viewer === 'provider' && canProposeRenewal({ status, endDate: c.endDate }, now),
      },
    };
  }

  private async load(id: string) {
    const c = await this.prisma.serviceContract.findUnique({ where: { id }, include: CONTRACT_INCLUDE });
    if (!c) throw new NotFoundException('Contract not found');
    return c;
  }

  private async notify(userId: string, role: 'customer' | 'provider', c: { id: string; reference: string }, key: string, params: Record<string, string | number> = {}) {
    try {
      const u = await this.prisma.user.findUnique({ where: { id: userId }, select: { locale: true } });
      const locale = u?.locale ?? 'ar';
      const all = { reference: c.reference, ...params };
      await this.notifications.create({
        userId,
        type: 'SERVICE_REQUEST_UPDATED',
        title: t(locale, `contracts.${key}.title` as MessageKey, all),
        message: t(locale, `contracts.${key}.body` as MessageKey, all),
        link: role === 'provider' ? `/provider/contracts/${c.id}` : `/technicians/contracts/${c.id}`,
        metadata: { kind: `SERVICE_CONTRACT_${key.toUpperCase()}`, serviceContractId: c.id, contractRole: role, reference: c.reference },
      });
    } catch (err) {
      this.logger.warn(`Contract notice ${key} failed: ${(err as Error).message}`);
    }
  }

  // ── provider ──────────────────────────────────────────────────────────────

  /** Customers I may propose to: jobs where they contacted me, and contacts from my profile (anonymous). */
  async candidates(userId: string) {
    const p = await this.providers.requireProvider(userId);
    const reveals = await this.prisma.serviceContactReveal.findMany({
      where: { providerId: p.id, createdAt: { gte: new Date(Date.now() - 180 * DAY_MS) } },
      orderBy: { createdAt: 'desc' },
      take: 100,
      select: { id: true, jobId: true, createdAt: true },
    });
    const jobIds = [...new Set(reveals.map((r) => r.jobId).filter(Boolean) as string[])];
    const jobs = jobIds.length
      ? await this.prisma.serviceJob.findMany({
          where: { id: { in: jobIds } },
          select: { id: true, reference: true, title: true, city: true, countryCode: true, regionId: true, brand: true, category: { select: { nameAr: true, nameEn: true, slug: true } } },
        })
      : [];
    const byId = new Map(jobs.map((j) => [j.id, j]));
    const seen = new Set<string>();
    const items: unknown[] = [];
    for (const r of reveals) {
      if (r.jobId) {
        if (seen.has(r.jobId)) continue;
        seen.add(r.jobId);
        const j = byId.get(r.jobId);
        if (j) items.push({ kind: 'JOB', jobId: j.id, reference: j.reference, title: j.title, category: j.category, city: j.city, countryCode: j.countryCode, regionId: j.regionId, brand: j.brand, contactedAt: r.createdAt });
      } else {
        items.push({ kind: 'PROFILE', revealId: r.id, contactedAt: r.createdAt });
      }
    }
    return { items };
  }

  async propose(userId: string, dto: ProposeContractDto, now = new Date(), renewalOf?: { id: string; customerId: string }) {
    const p = await this.providers.requireProvider(userId, { forOffer: true }, now);
    // Owner, 2026-12-21: maintenance contracts are a company product; a single
    // technician sends offers per job instead.
    if (p.kind !== 'COMPANY') throw this.error(HttpStatus.FORBIDDEN, 'CONTRACT_COMPANY_ONLY', t(p.locale, 'contracts.err.companyOnly'));
    const sources = [dto.jobId, dto.revealId, dto.customerPhone].filter(Boolean).length;
    if (!renewalOf && sources !== 1) throw new BadRequestException('Give exactly one of jobId, revealId or customerPhone');
    const today = await this.prisma.serviceContract.count({ where: { providerId: p.id, createdAt: { gte: new Date(now.getTime() - DAY_MS) } } });
    const proposalCap = await readRegistryNumber(this.prisma, PROPOSALS_PER_DAY_KEY);
    if (today >= proposalCap) throw this.error(HttpStatus.TOO_MANY_REQUESTS, 'CONTRACT_PROPOSAL_CAP', 'Too many contract offers today', { limit: proposalCap });

    let customerId: string | null = renewalOf?.customerId ?? null;
    let job: { id: string; countryCode: string; regionId: string | null; city: string | null; brand: string | null } | null = null;
    if (dto.jobId) {
      const reveal = await this.prisma.serviceContactReveal.findFirst({ where: { jobId: dto.jobId, providerId: p.id }, select: { userId: true } });
      if (!reveal) throw this.error(HttpStatus.FORBIDDEN, 'CONTRACT_NO_CONTACT', 'The customer has not contacted you on this job');
      job = await this.prisma.serviceJob.findUnique({ where: { id: dto.jobId }, select: { id: true, countryCode: true, regionId: true, city: true, brand: true } });
      customerId = reveal.userId;
    } else if (dto.revealId) {
      const reveal = await this.prisma.serviceContactReveal.findFirst({ where: { id: dto.revealId, providerId: p.id }, select: { userId: true } });
      if (!reveal) throw this.error(HttpStatus.FORBIDDEN, 'CONTRACT_NO_CONTACT', 'Unknown contact');
      customerId = reveal.userId;
    } else if (dto.customerPhone) {
      const parsed = parsePhone(dto.customerPhone, p.countryCode);
      if (!parsed) throw this.error(HttpStatus.BAD_REQUEST, 'CONTRACT_PHONE', 'Invalid phone number');
      const u = await this.prisma.user.findFirst({ where: { OR: [{ loginPhone: parsed.e164 }, { phone: parsed.e164 }], isActive: true }, select: { id: true } });
      if (!u) throw this.error(HttpStatus.NOT_FOUND, 'CONTRACT_CUSTOMER_NOT_FOUND', 'No Montra account with this phone: ask the customer to sign in to Montra first');
      customerId = u.id;
    }
    if (!customerId) throw new BadRequestException('Unknown customer');
    if (customerId === userId) throw this.error(HttpStatus.BAD_REQUEST, 'CONTRACT_SELF', 'You cannot propose a contract to yourself');

    const country = await this.geo.enabledCountry(dto.countryCode ?? job?.countryCode ?? p.countryCode);
    const regionId = dto.regionId ?? (job && job.countryCode === country.code ? job.regionId : null);
    await this.geo.assertRegion(country.code, regionId);
    const startDate = new Date(dto.startDate);
    const problem = contractTermsProblem(
      { elevatorsCount: dto.elevatorsCount, monthlyPrice: dto.monthlyPrice, visitsPerMonth: dto.visitsPerMonth, months: dto.months, startDate },
      now,
    );
    if (problem && !(renewalOf && problem === 'START_DATE')) throw this.error(HttpStatus.BAD_REQUEST, `CONTRACT_${problem}`, `Invalid contract terms: ${problem}`);
    const settings = await readProviderSettings(this.prisma);

    let created: { id: string } | null = null;
    for (let attempt = 0; attempt < 4 && !created; attempt++) {
      try {
        created = await this.prisma.serviceContract.create({
          data: {
            reference: newReference('SC'),
            providerId: p.id,
            customerId,
            jobId: job?.id ?? null,
            renewalOfId: renewalOf?.id ?? null,
            elevatorsCount: dto.elevatorsCount,
            buildingAddress: dto.buildingAddress,
            brand: dto.brand ?? job?.brand ?? null,
            countryCode: country.code,
            regionId,
            city: dto.city ?? job?.city ?? null,
            monthlyPrice: roundMoney(dto.monthlyPrice, country.currencyDecimals) ?? 0,
            currency: country.currency,
            currencyDecimals: country.currencyDecimals,
            visitsPerMonth: dto.visitsPerMonth,
            months: dto.months,
            startDate,
            endDate: contractEndDate(startDate, dto.months),
            terms: dto.terms ?? null,
            billing: billingFor(settings.contractBilling),
            // Frozen now so a later settings change never reprices a signed contract (docs/MONEY.md §3).
            commissionPercent: settings.contractBilling && settings.contractCommissionPercent > 0 ? settings.contractCommissionPercent : null,
          },
          select: { id: true },
        });
      } catch (err) {
        if (!isUniqueViolation(err)) throw err;
      }
    }
    if (!created) throw new ConflictException('Please try again');
    const c = await this.load(created.id);
    await this.notify(customerId, 'customer', c, 'proposed', { name: p.displayName, elevators: c.elevatorsCount, visits: c.visitsPerMonth, months: c.months });
    return this.view(c, 'provider', now);
  }

  async providerList(userId: string, q: ContractListQueryDto, now = new Date()) {
    const p = await this.providers.requireProvider(userId);
    return this.list({ providerId: p.id, ...(q.status ? { status: q.status } : {}) }, q, 'provider', now);
  }

  async providerGet(userId: string, id: string, now = new Date()) {
    const p = await this.providers.requireProvider(userId);
    const c = await this.load(id);
    if (c.providerId !== p.id) throw new NotFoundException('Contract not found');
    return this.view(c, 'provider', now);
  }

  async withdraw(userId: string, id: string, now = new Date()) {
    const p = await this.providers.requireProvider(userId);
    const r = await this.prisma.serviceContract.updateMany({ where: { id, providerId: p.id, status: 'PROPOSED' }, data: { status: 'WITHDRAWN', withdrawnAt: now } });
    if (r.count !== 1) throw this.error(HttpStatus.CONFLICT, 'CONTRACT_STATE', 'Only a pending offer can be withdrawn');
    return this.providerGet(userId, id, now);
  }

  async renew(userId: string, id: string, dto: RenewContractDto, now = new Date()) {
    const p = await this.providers.requireProvider(userId, { forOffer: true }, now);
    const c = await this.load(id);
    if (c.providerId !== p.id) throw new NotFoundException('Contract not found');
    if (!canProposeRenewal({ status: c.status as ContractStatus, endDate: c.endDate }, now)) {
      throw this.error(HttpStatus.CONFLICT, 'CONTRACT_RENEWAL_WINDOW', 'A renewal can be proposed from 60 days before the end until 30 days after it');
    }
    const pending = await this.prisma.serviceContract.count({ where: { renewalOfId: c.id, status: { in: ['PROPOSED', 'ACTIVE'] } } });
    if (pending) throw this.error(HttpStatus.CONFLICT, 'CONTRACT_RENEWAL_EXISTS', 'A renewal is already proposed or active');
    const start = c.endDate.getTime() > now.getTime() ? c.endDate : now;
    return this.propose(
      userId,
      {
        elevatorsCount: c.elevatorsCount,
        buildingAddress: c.buildingAddress,
        brand: c.brand ?? undefined,
        countryCode: c.countryCode,
        regionId: c.regionId ?? undefined,
        city: c.city ?? undefined,
        monthlyPrice: dto.monthlyPrice ?? num(c.monthlyPrice) ?? 0,
        visitsPerMonth: dto.visitsPerMonth ?? c.visitsPerMonth,
        months: dto.months ?? c.months,
        startDate: start.toISOString(),
        terms: dto.terms ?? c.terms ?? undefined,
      },
      now,
      { id: c.id, customerId: c.customerId },
    );
  }

  async logVisit(userId: string, id: string, visitId: string, dto: LogVisitDto, now = new Date()) {
    const p = await this.providers.requireProvider(userId);
    const c = await this.load(id);
    if (c.providerId !== p.id) throw new NotFoundException('Contract not found');
    if (c.status !== 'ACTIVE') throw this.error(HttpStatus.CONFLICT, 'CONTRACT_STATE', 'Visits are logged on active contracts only');
    const v = c.visits.find((x) => x.id === visitId);
    if (!v) throw new NotFoundException('Visit not found');
    const visitedAt = new Date(dto.visitedAt);
    const ok = canLogVisit({ status: v.status as VisitStatus, dueDate: v.dueDate }, visitedAt, now);
    if (ok !== 'OK') throw this.error(HttpStatus.CONFLICT, `VISIT_${ok}`, `This visit cannot be logged now (${ok})`);
    const bad = foreignMedia(dto.photos, null, mediaBases());
    if (bad.length) throw this.error(HttpStatus.BAD_REQUEST, 'MEDIA_NOT_ALLOWED', 'Upload the photos to Montra first', { urls: bad });
    const issues = cleanIssues(dto.issues);
    const r = await this.prisma.serviceContractVisit.updateMany({
      where: { id: v.id, status: v.status },
      data: {
        status: 'LOGGED',
        visitedAt,
        notes: dto.notes ?? null,
        photos: dto.photos?.length ? dto.photos : Prisma.DbNull,
        issues: issues.length ? (issues as unknown as Prisma.InputJsonValue) : Prisma.DbNull,
        loggedAt: now,
        confirmedAt: null,
        confirmedBy: null,
        disputeNote: null,
      },
    });
    if (r.count !== 1) throw this.error(HttpStatus.CONFLICT, 'VISIT_STATE', 'The visit changed; reload');
    await this.notify(c.customerId, 'customer', c, 'visitLogged', { name: c.provider.displayName });
    return this.providerGet(userId, id, now);
  }

  // ── customer ──────────────────────────────────────────────────────────────

  async customerList(userId: string, q: ContractListQueryDto, now = new Date()) {
    return this.list({ customerId: userId, ...(q.status ? { status: q.status } : {}) }, q, 'customer', now);
  }

  async customerGet(userId: string, id: string, now = new Date()) {
    const c = await this.load(id);
    if (c.customerId !== userId) throw new NotFoundException('Contract not found');
    return this.view(c, 'customer', now);
  }

  async accept(userId: string, id: string, now = new Date()) {
    const c = await this.load(id);
    if (c.customerId !== userId) throw new NotFoundException('Contract not found');
    if (c.status !== 'PROPOSED') throw this.error(HttpStatus.CONFLICT, 'CONTRACT_STATE', 'This offer is no longer pending');
    // Re-validate the start date at acceptance: an old offer may start in the past (≤ 31 days is fine: already running).
    const schedule = buildVisitSchedule(c.startDate, c.months, c.visitsPerMonth);
    await this.prisma.$transaction(async (tx) => {
      const r = await tx.serviceContract.updateMany({ where: { id, status: 'PROPOSED' }, data: { status: 'ACTIVE', acceptedAt: now } });
      if (r.count !== 1) throw this.error(HttpStatus.CONFLICT, 'CONTRACT_STATE', 'This offer is no longer pending');
      await tx.serviceContractVisit.createMany({ data: schedule.map((v) => ({ contractId: id, seq: v.seq, dueDate: v.dueDate })), skipDuplicates: true });
    });
    await this.notify(c.provider.userId, 'provider', c, 'accepted');
    await this.providers.refreshBadges(c.providerId, now).catch(() => undefined);
    return this.customerGet(userId, id, now);
  }

  /**
   * «اقبل العقد»: the customer accepts a provider's maintenance-contract offer
   * on their job. The contract is created ACTIVE straight from the offer's
   * terms (monthlyPrice, visitsPerMonth, months) with its visit schedule; money
   * stays between the two parties (billing OFF_PLATFORM: Montra is not a party).
   * The job stops taking offers.
   */
  async acceptOfferContract(
    userId: string,
    offerId: string,
    dto: { buildingAddress: string; elevatorsCount?: number; startDate?: string },
    now = new Date(),
  ) {
    const offer = await this.prisma.serviceJobOffer.findUnique({
      where: { id: offerId },
      select: {
        id: true,
        status: true,
        hiddenAt: true,
        providerId: true,
        monthlyPrice: true,
        visitsPerMonth: true,
        months: true,
        provider: { select: { id: true, userId: true, displayName: true, hiddenAt: true } },
        job: { select: { id: true, userId: true, status: true, countryCode: true, regionId: true, city: true, brand: true, category: { select: { slug: true } } } },
      },
    });
    if (!offer || offer.job.userId !== userId || offer.hiddenAt || offer.provider.hiddenAt) throw new NotFoundException('Offer not found');
    const locale = (await this.prisma.user.findUnique({ where: { id: userId }, select: { locale: true } }))?.locale ?? 'ar';
    if (!isContractCategory(offer.job.category?.slug) || offer.monthlyPrice == null || offer.visitsPerMonth == null || offer.months == null) {
      throw this.error(HttpStatus.BAD_REQUEST, 'CONTRACT_NO_OFFER_TERMS', t(locale, 'contracts.err.noContractOffer'));
    }
    if (offer.status !== 'ACTIVE') throw this.error(HttpStatus.CONFLICT, 'CONTRACT_STATE', 'This offer is no longer available');
    const existing = await this.prisma.serviceContract.findFirst({ where: { jobId: offer.job.id, customerId: userId, status: { in: ['PROPOSED', 'ACTIVE'] }, providerId: offer.providerId } });
    if (existing?.status === 'ACTIVE') throw this.error(HttpStatus.CONFLICT, 'CONTRACT_ALREADY_ACCEPTED', t(locale, 'contracts.err.alreadyAccepted'));
    const startDate = dto.startDate ? new Date(dto.startDate) : dayStartOf(now);
    const terms = {
      elevatorsCount: dto.elevatorsCount ?? 1,
      monthlyPrice: Number(offer.monthlyPrice),
      visitsPerMonth: offer.visitsPerMonth,
      months: offer.months,
      startDate,
    };
    const problem = contractTermsProblem(terms, now);
    if (problem) throw this.error(HttpStatus.BAD_REQUEST, `CONTRACT_${problem}`, `Invalid contract terms: ${problem}`);
    const country = await this.geo.enabledCountry(offer.job.countryCode);
    const schedule = buildVisitSchedule(startDate, terms.months, terms.visitsPerMonth);

    let createdId: string | null = null;
    for (let attempt = 0; attempt < 4 && !createdId; attempt++) {
      try {
        createdId = await this.prisma.$transaction(async (tx) => {
          const c = await tx.serviceContract.create({
            data: {
              reference: newReference('SC'),
              providerId: offer.providerId,
              customerId: userId,
              jobId: offer.job.id,
              status: 'ACTIVE',
              acceptedAt: now,
              elevatorsCount: terms.elevatorsCount,
              buildingAddress: dto.buildingAddress.trim(),
              brand: offer.job.brand ?? null,
              countryCode: country.code,
              regionId: offer.job.regionId,
              city: offer.job.city,
              monthlyPrice: roundMoney(terms.monthlyPrice, country.currencyDecimals) ?? 0,
              currency: country.currency,
              currencyDecimals: country.currencyDecimals,
              visitsPerMonth: terms.visitsPerMonth,
              months: terms.months,
              startDate,
              endDate: contractEndDate(startDate, terms.months),
              // Montra is not a party: the price is recorded, never billed.
              billing: 'OFF_PLATFORM',
            },
            select: { id: true },
          });
          await tx.serviceContractVisit.createMany({ data: schedule.map((v) => ({ contractId: c.id, seq: v.seq, dueDate: v.dueDate })) });
          // A provider proposal on the same job is superseded by the accepted offer.
          if (existing?.status === 'PROPOSED') {
            await tx.serviceContract.updateMany({ where: { id: existing.id, status: 'PROPOSED' }, data: { status: 'WITHDRAWN', withdrawnAt: now } });
          }
          await tx.serviceJob.updateMany({ where: { id: offer.job.id, status: 'OPEN' }, data: { status: 'CLOSED', closedAt: now } });
          return c.id;
        });
      } catch (err) {
        if (!isUniqueViolation(err)) throw err;
      }
    }
    if (!createdId) throw new ConflictException('Please try again');
    const c = await this.load(createdId);
    await this.notify(offer.provider.userId, 'provider', c, 'accepted');
    await this.providers.refreshBadges(offer.providerId, now).catch(() => undefined);
    return this.view(c, 'customer', now);
  }

  async decline(userId: string, id: string, reason: string | undefined, now = new Date()) {
    const c = await this.load(id);
    if (c.customerId !== userId) throw new NotFoundException('Contract not found');
    const r = await this.prisma.serviceContract.updateMany({ where: { id, status: 'PROPOSED' }, data: { status: 'DECLINED', declinedAt: now, declineReason: reason ?? null } });
    if (r.count !== 1) throw this.error(HttpStatus.CONFLICT, 'CONTRACT_STATE', 'This offer is no longer pending');
    await this.notify(c.provider.userId, 'provider', c, 'declined');
    return this.customerGet(userId, id, now);
  }

  async confirmVisit(userId: string, id: string, visitId: string, now = new Date()) {
    const c = await this.load(id);
    if (c.customerId !== userId) throw new NotFoundException('Contract not found');
    const r = await this.prisma.serviceContractVisit.updateMany({ where: { id: visitId, contractId: id, status: 'LOGGED' }, data: { status: 'CONFIRMED', confirmedAt: now, confirmedBy: 'CUSTOMER' } });
    if (r.count !== 1) throw this.error(HttpStatus.CONFLICT, 'VISIT_STATE', 'Only a logged visit can be confirmed');
    return this.customerGet(userId, id, now);
  }

  async disputeVisit(userId: string, id: string, visitId: string, note: string, now = new Date()) {
    const c = await this.load(id);
    if (c.customerId !== userId) throw new NotFoundException('Contract not found');
    const v = c.visits.find((x) => x.id === visitId);
    const r = await this.prisma.serviceContractVisit.updateMany({ where: { id: visitId, contractId: id, status: 'LOGGED' }, data: { status: 'DISPUTED', disputeNote: note } });
    if (r.count !== 1 || !v) throw this.error(HttpStatus.CONFLICT, 'VISIT_STATE', 'Only a logged visit can be disputed');
    await this.notify(c.provider.userId, 'provider', c, 'visitDisputed', { seq: v.seq, note });
    return this.customerGet(userId, id, now);
  }

  /** The customer posted the part request from an issue's draft: remember it on the visit. */
  async linkPartRequest(userId: string, id: string, visitId: string, index: number, partRequestId: string, now = new Date()) {
    const c = await this.load(id);
    if (c.customerId !== userId) throw new NotFoundException('Contract not found');
    const v = c.visits.find((x) => x.id === visitId);
    if (!v) throw new NotFoundException('Visit not found');
    const pr = await this.prisma.partRequest.findFirst({ where: { id: partRequestId, userId }, select: { id: true } });
    if (!pr) throw new NotFoundException('Part request not found');
    const issues = readIssues(v.issues);
    if (!issues[index]) throw new NotFoundException('Issue not found');
    issues[index] = { ...issues[index], partRequestId };
    await this.prisma.serviceContractVisit.update({ where: { id: v.id }, data: { issues: issues as unknown as Prisma.InputJsonValue } });
    return this.customerGet(userId, id, now);
  }

  // ── both sides ────────────────────────────────────────────────────────────

  async cancel(userId: string, id: string, reason: string, as: 'CUSTOMER' | 'PROVIDER' | 'ADMIN', now = new Date()) {
    const c = await this.load(id);
    if (as === 'CUSTOMER' && c.customerId !== userId) throw new NotFoundException('Contract not found');
    if (as === 'PROVIDER' && c.provider.userId !== userId) throw new NotFoundException('Contract not found');
    const d = cancelDecision({ status: c.status as ContractStatus, actor: as, reason });
    if (d === 'STATE') throw this.error(HttpStatus.CONFLICT, 'CONTRACT_STATE', 'Only an active contract can be cancelled');
    if (d === 'REASON') throw this.error(HttpStatus.BAD_REQUEST, 'CONTRACT_REASON', 'Give a reason');
    await this.prisma.$transaction(async (tx) => {
      const r = await tx.serviceContract.updateMany({ where: { id, status: 'ACTIVE' }, data: { status: 'CANCELLED', cancelledAt: now, cancelledBy: as, cancelReason: reason } });
      if (r.count !== 1) throw this.error(HttpStatus.CONFLICT, 'CONTRACT_STATE', 'Only an active contract can be cancelled');
      // Future visits are cancelled; logged ones stay confirmable.
      await tx.serviceContractVisit.updateMany({ where: { contractId: id, status: 'SCHEDULED' }, data: { status: 'CANCELLED' } });
    });
    if (as !== 'CUSTOMER') await this.notify(c.customerId, 'customer', c, 'cancelled', { reason });
    if (as !== 'PROVIDER') await this.notify(c.provider.userId, 'provider', c, 'cancelled', { reason });
    await this.providers.refreshBadges(c.providerId, now).catch(() => undefined);
    const fresh = await this.load(id);
    return this.view(fresh, as === 'CUSTOMER' ? 'customer' : as === 'PROVIDER' ? 'provider' : 'admin', now);
  }

  private async list(where: Prisma.ServiceContractWhereInput, q: { page?: number; limit?: number }, viewer: Viewer, now: Date) {
    const page = q.page ?? 1;
    const limit = q.limit ?? 20;
    const [rows, total] = await Promise.all([
      this.prisma.serviceContract.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * limit, take: limit, include: CONTRACT_INCLUDE }),
      this.prisma.serviceContract.count({ where }),
    ]);
    const items = [];
    for (const r of rows) items.push(await this.view(r, viewer, now, false));
    return { items, total, page, limit };
  }

  // ── admin ─────────────────────────────────────────────────────────────────

  async adminList(q: AdminContractsQueryDto, now = new Date()) {
    const and: Prisma.ServiceContractWhereInput[] = [];
    if (q.status) and.push({ status: q.status });
    if (q.countryCode) and.push({ countryCode: q.countryCode });
    if (q.disputed) and.push({ visits: { some: { status: 'DISPUTED' } } });
    if (q.search) and.push({ OR: [{ reference: { contains: q.search } }, { buildingAddress: { contains: q.search } }, { provider: { displayName: { contains: q.search } } }] });
    return this.list(and.length ? { AND: and } : {}, q, 'admin', now);
  }

  async adminGet(id: string, now = new Date()) {
    return this.view(await this.load(id), 'admin', now);
  }

  /** Admin KPIs: contracts by status, active elevators, recorded monthly value per currency, visit confirmation. */
  async kpis(q: { from: Date; to: Date; countryCode?: string }, now = new Date()) {
    const country = q.countryCode ? { countryCode: q.countryCode } : {};
    const [byStatus, active, proposed, accepted, visits] = await Promise.all([
      this.prisma.serviceContract.groupBy({ by: ['status'], where: country, _count: { _all: true } }),
      this.prisma.serviceContract.groupBy({ by: ['currency'], where: { ...country, status: 'ACTIVE' }, _sum: { monthlyPrice: true, elevatorsCount: true }, _count: { _all: true } }),
      this.prisma.serviceContract.count({ where: { ...country, createdAt: { gte: q.from, lte: q.to } } }),
      this.prisma.serviceContract.count({ where: { ...country, acceptedAt: { gte: q.from, lte: q.to } } }),
      this.prisma.serviceContractVisit.groupBy({ by: ['status'], where: { dueDate: { gte: q.from, lte: q.to < now ? q.to : now }, contract: country }, _count: { _all: true } }),
    ]);
    const v = Object.fromEntries(visits.map((r) => [r.status, r._count._all])) as Record<string, number>;
    const due = (v.LOGGED ?? 0) + (v.CONFIRMED ?? 0) + (v.DISPUTED ?? 0) + (v.MISSED ?? 0) + (v.SCHEDULED ?? 0);
    return {
      byStatus: Object.fromEntries(byStatus.map((r) => [r.status, r._count._all])),
      proposed,
      accepted,
      acceptRate: proposed ? Math.round((Math.min(accepted, proposed) / proposed) * 100) : null,
      active: active.map((r) => ({ currency: r.currency, contracts: r._count._all, elevators: Number(r._sum.elevatorsCount ?? 0), monthlyValue: Number(r._sum.monthlyPrice ?? 0) })),
      visits: {
        byStatus: v,
        /** Done (logged/confirmed/disputed) ÷ due in the period. */
        doneRate: due ? Math.round((((v.LOGGED ?? 0) + (v.CONFIRMED ?? 0) + (v.DISPUTED ?? 0)) / due) * 100) : null,
        disputed: v.DISPUTED ?? 0,
        missed: v.MISSED ?? 0,
      },
    };
  }

  // ── scheduler steps (idempotent: conditional updates / claimed timestamps) ─

  async expireProposals(now = new Date()) {
    const due = await this.prisma.serviceContract.findMany({
      where: { status: 'PROPOSED', createdAt: { lte: new Date(now.getTime() - CONTRACT_LIMITS.proposalTtlDays * DAY_MS) } },
      take: 200,
      include: CONTRACT_INCLUDE,
    });
    for (const c of due) {
      const r = await this.prisma.serviceContract.updateMany({ where: { id: c.id, status: 'PROPOSED' }, data: { status: 'EXPIRED', expiredAt: now } });
      if (r.count === 1) await this.notify(c.provider.userId, 'provider', c, 'expired');
    }
    return due.length;
  }

  async completeEnded(now = new Date()) {
    const due = await this.prisma.serviceContract.findMany({ where: { status: 'ACTIVE', endDate: { lte: now } }, take: 200, include: CONTRACT_INCLUDE });
    for (const c of due) {
      const r = await this.prisma.serviceContract.updateMany({ where: { id: c.id, status: 'ACTIVE' }, data: { status: 'COMPLETED', completedAt: now } });
      if (r.count !== 1) continue;
      await this.notify(c.customerId, 'customer', c, 'completed');
      await this.notify(c.provider.userId, 'provider', c, 'completed');
      await this.providers.refreshBadges(c.providerId, now).catch(() => undefined);
    }
    return due.length;
  }

  async renewalNotices(now = new Date()) {
    const quiet = await quietCountryCodes(this.prisma, now);
    const due = await this.prisma.serviceContract.findMany({
      where: { status: 'ACTIVE', renewalNoticeAt: null, ...(quiet.length ? { countryCode: { notIn: quiet } } : {}), endDate: { gt: now, lte: new Date(now.getTime() + CONTRACT_LIMITS.renewalNoticeDays * DAY_MS) } },
      take: 200,
      include: CONTRACT_INCLUDE,
    });
    for (const c of due) {
      const r = await this.prisma.serviceContract.updateMany({ where: { id: c.id, renewalNoticeAt: null }, data: { renewalNoticeAt: now } });
      if (r.count !== 1) continue;
      const date = c.endDate.toISOString().slice(0, 10);
      await this.notify(c.customerId, 'customer', c, 'renewal', { date });
      await this.notify(c.provider.userId, 'provider', c, 'renewal', { date });
    }
    return due.length;
  }

  /** "Visit tomorrow" to both sides, once per visit. */
  async visitReminders(now = new Date()) {
    const quiet = await quietCountryCodes(this.prisma, now);
    const due = await this.prisma.serviceContractVisit.findMany({
      where: {
        status: 'SCHEDULED',
        reminderAt: null,
        dueDate: { gt: now, lte: new Date(now.getTime() + CONTRACT_LIMITS.reminderBeforeMs) },
        contract: { status: 'ACTIVE', ...(quiet.length ? { countryCode: { notIn: quiet } } : {}) },
      },
      take: 300,
      include: { contract: { include: { provider: { select: { userId: true } } } } },
    });
    for (const v of due) {
      const r = await this.prisma.serviceContractVisit.updateMany({ where: { id: v.id, reminderAt: null }, data: { reminderAt: now } });
      if (r.count !== 1) continue;
      const params = { seq: v.seq, address: v.contract.buildingAddress };
      await this.notify(v.contract.customerId, 'customer', v.contract, 'visitSoon', params);
      await this.notify(v.contract.provider.userId, 'provider', v.contract, 'visitSoon', params);
    }
    return due.length;
  }

  /** Logged visits the customer left unanswered → CONFIRMED (AUTO); scheduled visits long past due → MISSED. */
  async settleVisits(now = new Date()) {
    const auto = await this.prisma.serviceContractVisit.updateMany({
      where: { status: 'LOGGED', loggedAt: { lte: new Date(now.getTime() - CONTRACT_LIMITS.autoConfirmDays * DAY_MS) } },
      data: { status: 'CONFIRMED', confirmedAt: now, confirmedBy: 'AUTO' },
    });
    const missed = await this.prisma.serviceContractVisit.updateMany({
      where: { status: 'SCHEDULED', dueDate: { lte: new Date(now.getTime() - CONTRACT_LIMITS.missedAfterDays * DAY_MS) } },
      data: { status: 'MISSED' },
    });
    return { autoConfirmed: auto.count, missed: missed.count };
  }
}

