import { ForbiddenException, HttpStatus, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { maskText } from '../open-market/contact-mask';
import { aggregateRatings, marketLimits, ratingDecision } from '../open-market/market-policy';
import { bestPhone } from '../open-market/open-market.util';
import { waLink } from '../common/phone/international-phone';
import { isVerifiedCompanyProvider } from '../providers/provider-eligibility';
import { filterServiceCategorySlugs } from '../providers/service-categories';
import {
  BidRow,
  RefundPlan,
  TenderSettings,
  TenderStatus,
  bidForBidder,
  bidderKind,
  biddingOpen,
  bidsForOwner,
  sealedEnvelopesForOwner,
  bidsRevealed,
  canTransition,
  cancelRefundPlan,
  deadlineOutcome,
  deadlineProblem,
  earlyClosePlan,
  feesFor,
  feesForTender,
  isCabinTender,
  CABIN_TENDER_SLUG,
  normalizeService,
  normalizeServices,
  roundMoney,
  splitServices,
  storedServiceVariants,
  tenderTeaser,
  TenderProgress,
  customerReliability,
  customerTenderRecord,
  scaleProblem,
  scaleView,
} from './tender-policy';
import { TenderFilesService } from './tender-files.service';
import { TenderPaymentsService, WalletAuditItem } from './tender-payments.service';
import { newReference, notifyTender, readTenderSettings, tenderError } from './tenders.util';
import type { CreateTenderDto, SubmitBidDto, UpdateTenderDto } from './dto/tenders.dto';
import { track } from '../analytics/track';
import { readRegistryNumber } from '../settings/settings-reader';

/** Scale fields of a create/update body (undefined = untouched, null = cleared). */
function scaleData(dto: { buildingType?: string | null; floors?: number | null; elevatorsCount?: number | null; valueBand?: string | null }) {
  const bad = scaleProblem(dto);
  if (bad) throw tenderError(HttpStatus.BAD_REQUEST, 'TENDER_SCALE', `Invalid ${bad}`, { field: bad });
  const out: Record<string, unknown> = {};
  for (const k of ['buildingType', 'floors', 'elevatorsCount', 'valueBand'] as const) if (dto[k] !== undefined) out[k] = dto[k] ?? null;
  return out as { buildingType?: string | null; floors?: number | null; elevatorsCount?: number | null; valueBand?: string | null };
}

type Tx = Prisma.TransactionClient;
const num = (v: unknown) => Number((v as { toString(): string })?.toString?.() ?? v);

/** Tenders a customer may create per rolling 24 h (drafts included): admin setting tenders.createPerDay. */
const CREATE_PER_DAY_KEY = 'tenders.createPerDay';

const FILE_SELECT = { id: true, filename: true, originalName: true, sizeBytes: true, mimeType: true } as const;

/** The teaser as a bidder sees it: the customer's typed title is masked like the rest of the tender text. */
function bidderTeaser(t: unknown) {
  const teaser = tenderTeaser(t as any);
  return { ...teaser, title: maskText(teaser.title) ?? '' };
}

/**
 * مناقصات — docs/TENDERS.md. Customers create tenders (fee → published),
 * verified companies (and, for SUPPLY, approved traders) pay an entry fee to
 * see the full file and place a SEALED bid, the customer compares after the
 * deadline (or an early close) and awards one company. Montra is not a party.
 *
 * Sealed bids: amounts leave this service only through tender-policy
 * `bidForBidder` (the bidder's own) and `bidsForOwner` (counts until close).
 */
@Injectable()
export class TendersService {
  private readonly logger = new Logger(TendersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly files: TenderFilesService,
    private readonly payments: TenderPaymentsService,
  ) {}

  settings(): Promise<TenderSettings> {
    return readTenderSettings(this.prisma);
  }

  /**
   * «Services wanted» → stored values: SUPPLY / OTHER kept, legacy fixed values
   * mapped to slugs, every slug must name an active service category offered in
   * the country (docs/SERVICES.md "Tenders and categories"). 400 TENDER_SERVICES otherwise.
   */
  async validateServices(input: unknown, countryCode: string, db: any = this.prisma): Promise<string[]> {
    const services = normalizeServices(input);
    if (!services.length) throw tenderError(HttpStatus.BAD_REQUEST, 'TENDER_SERVICES', 'Choose at least one service');
    const { slugs } = splitServices(services);
    if (slugs.length) {
      const ok = new Set(await filterServiceCategorySlugs(db, slugs, countryCode));
      const bad = slugs.filter((x) => !ok.has(x));
      if (bad.length) throw tenderError(HttpStatus.BAD_REQUEST, 'TENDER_SERVICES', `Unknown or unavailable service: ${bad.join(', ')}`);
    }
    return services;
  }

  // ── customer: create / edit ──────────────────────────────────────────────

  /** The shared B↔C contract: returns `{ id, status: 'DRAFT', … }`; the customer then pays to publish. */
  async createDraft(userId: string, dto: CreateTenderDto) {
    const s = await this.settings();
    if (!s.enabled) throw tenderError(HttpStatus.FORBIDDEN, 'TENDERS_DISABLED', 'Tenders are not available right now');
    const recent = await this.prisma.tender.count({ where: { customerId: userId, createdAt: { gte: new Date(Date.now() - 86_400_000) } } });
    const createCap = await readRegistryNumber(this.prisma, CREATE_PER_DAY_KEY);
    if (recent >= createCap) throw tenderError(HttpStatus.TOO_MANY_REQUESTS, 'TENDER_CREATE_CAP', `At most ${createCap} tenders per day`);

    const place = await this.checkPlace(dto.countryCode, dto.regionId ?? null);
    const services = await this.validateServices(dto.services, place.code);
    if (!feesForTender(s, place.code, services)) {
      throw tenderError(HttpStatus.CONFLICT, 'TENDER_FEES_NOT_CONFIGURED', 'Tenders are not open in this country yet');
    }
    const deadline = new Date(dto.deadline);
    this.assertDeadline(deadline, s);
    if (dto.sourceProjectId) {
      const project = await this.prisma.project.findUnique({ where: { id: dto.sourceProjectId }, select: { installerId: true } });
      if (!project || project.installerId !== userId) throw tenderError(HttpStatus.BAD_REQUEST, 'TENDER_PROJECT', 'Unknown project');
    }

    for (let attempt = 0; ; attempt++) {
      try {
        const id = await this.prisma.$transaction(async (tx) => {
          const fileIds = await this.files.resolveOwn(tx, userId, dto.attachments, {});
          const tender = await tx.tender.create({
            data: {
              reference: newReference('TN'),
              customerId: userId,
              title: dto.title,
              description: dto.description ?? null,
              services,
              hasSupply: services.includes('SUPPLY'),
              countryCode: place.code,
              regionId: dto.regionId ?? null,
              currency: place.currency,
              currencyDecimals: place.currencyDecimals,
              deadline,
              siteVisitNote: dto.siteVisitNote ?? null,
              sourceProjectId: dto.sourceProjectId ?? null,
              ...scaleData(dto),
              items: dto.items?.length
                ? { create: dto.items.map((it, i) => ({ itemId: it.itemId ?? null, name: it.name, specs: it.specs ?? null, quantity: it.quantity, unit: it.unit ?? null, sortOrder: i })) }
                : undefined,
            },
          });
          await this.files.setFiles(tx, { tenderId: tender.id }, fileIds);
          return tender.id;
        });
        return this.ownerDetail(userId, id);
      } catch (err) {
        if (attempt < 3 && err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') continue;
        throw err;
      }
    }
  }

  async update(userId: string, id: string, dto: UpdateTenderDto) {
    const s = await this.settings();
    await this.prisma.$transaction(async (tx) => {
      const t = await this.payments.lockTender(tx, id);
      if (t.customerId !== userId) throw new NotFoundException('Tender not found');
      const activePayment = await tx.tenderPayment.count({
        where: { tenderId: id, purpose: 'CREATION', status: { in: ['RECEIPT_SUBMITTED', 'CONFIRMED'] } },
      });
      if (!(t.status === 'DRAFT' || t.status === 'PENDING_PAYMENT') || activePayment > 0) {
        throw tenderError(HttpStatus.CONFLICT, 'TENDER_LOCKED', 'This tender can no longer be edited');
      }
      const data: Prisma.TenderUpdateInput = {};
      if (dto.title !== undefined) data.title = dto.title;
      if (dto.description !== undefined) data.description = dto.description || null;
      if (dto.siteVisitNote !== undefined) data.siteVisitNote = dto.siteVisitNote || null;
      Object.assign(data, scaleData(dto));
      if (dto.services !== undefined || (dto.countryCode !== undefined && dto.countryCode !== t.countryCode)) {
        // Re-checked against the final country: a category may not be offered in the new one.
        const services = await this.validateServices(dto.services ?? t.services, dto.countryCode ?? t.countryCode, tx);
        data.services = services;
        data.hasSupply = services.includes('SUPPLY');
      }
      if (dto.deadline !== undefined) {
        const d = new Date(dto.deadline);
        this.assertDeadline(d, s);
        data.deadline = d;
      }
      if (dto.countryCode !== undefined || dto.regionId !== undefined) {
        const code = dto.countryCode ?? t.countryCode;
        if (code !== t.countryCode && t.status !== 'DRAFT') {
          throw tenderError(HttpStatus.CONFLICT, 'TENDER_LOCKED', 'Cancel the pending payment before changing the country');
        }
        const place = await this.checkPlace(code, dto.regionId ?? (code === t.countryCode ? t.regionId : null));
        if (!feesForTender(s, place.code, dto.services ?? t.services)) throw tenderError(HttpStatus.CONFLICT, 'TENDER_FEES_NOT_CONFIGURED', 'Tenders are not open in this country yet');
        data.countryCode = place.code;
        data.currency = place.currency;
        data.currencyDecimals = place.currencyDecimals;
        data.regionId = dto.regionId ?? (code === t.countryCode ? t.regionId : null);
      }
      await tx.tender.update({ where: { id }, data });
      if (dto.items !== undefined) {
        await tx.tenderItem.deleteMany({ where: { tenderId: id } });
        if (dto.items.length) {
          await tx.tenderItem.createMany({
            data: dto.items.map((it, i) => ({ tenderId: id, itemId: it.itemId ?? null, name: it.name, specs: it.specs ?? null, quantity: it.quantity, unit: it.unit ?? null, sortOrder: i })),
          });
        }
      }
      if (dto.attachments !== undefined) {
        const fileIds = await this.files.resolveOwn(tx, userId, dto.attachments, { tenderId: id });
        await this.files.setFiles(tx, { tenderId: id }, fileIds);
      }
    });
    return this.ownerDetail(userId, id);
  }

  private assertDeadline(deadline: Date, s: TenderSettings) {
    const p = deadlineProblem(deadline, new Date(), s);
    if (p === 'TOO_SOON') throw tenderError(HttpStatus.BAD_REQUEST, 'TENDER_DEADLINE_TOO_SOON', `The deadline must be at least ${s.minDurationHours} hours away`, { minHours: s.minDurationHours });
    if (p === 'TOO_FAR') throw tenderError(HttpStatus.BAD_REQUEST, 'TENDER_DEADLINE_TOO_FAR', `The deadline must be within ${s.maxDurationDays} days`, { maxDays: s.maxDurationDays });
    if (p) throw tenderError(HttpStatus.BAD_REQUEST, 'TENDER_DEADLINE_INVALID', 'Invalid deadline');
  }

  private async checkPlace(countryCode: string, regionId: string | null) {
    const country = await this.prisma.country.findUnique({
      where: { code: countryCode.toUpperCase() },
      select: { code: true, isEnabled: true, currency: true, currencyDecimals: true },
    });
    if (!country || !country.isEnabled) throw tenderError(HttpStatus.BAD_REQUEST, 'COUNTRY_NOT_ENABLED', 'Montra is not open in this country yet');
    if (regionId) {
      const region = await this.prisma.region.findUnique({ where: { id: regionId }, select: { countryCode: true } });
      if (!region || region.countryCode !== country.code) throw tenderError(HttpStatus.BAD_REQUEST, 'REGION_INVALID', 'The region is not in this country');
    }
    return country;
  }

  /** Fees shown before paying/joining (in the country's currency). */
  async fees(countryCode: string) {
    const s = await this.settings();
    const country = await this.prisma.country.findUnique({ where: { code: countryCode }, select: { code: true, currency: true, currencyDecimals: true, isEnabled: true } });
    const f = country ? feesFor(s, country.code) : null;
    return {
      enabled: s.enabled && !!country?.isEnabled && !!f,
      countryCode,
      currency: country?.currency ?? null,
      currencyDecimals: country?.currencyDecimals ?? 2,
      creationFee: f ? roundMoney(f.creation, country!.currencyDecimals) : null,
      entryFee: f ? roundMoney(f.entry, country!.currencyDecimals) : null,
      minDurationHours: s.minDurationHours,
      maxDurationDays: s.maxDurationDays,
    };
  }

  // ── customer: pay to publish ─────────────────────────────────────────────

  async payCreation(userId: string, id: string, method: 'WALLET' | 'BANK_TRANSFER') {
    const s = await this.settings();
    if (!s.enabled) throw tenderError(HttpStatus.FORBIDDEN, 'TENDERS_DISABLED', 'Tenders are not available right now');
    const audits: WalletAuditItem[] = [];
    const result = await this.prisma.$transaction(async (tx) => {
      const t = await this.payments.lockTender(tx, id);
      if (t.customerId !== userId) throw new NotFoundException('Tender not found');
      if (!canTransition(t.status as TenderStatus, 'PUBLISH') || t.hiddenAt) {
        throw tenderError(HttpStatus.CONFLICT, 'TENDER_STATE', `The tender is ${t.status}`);
      }
      this.assertDeadline(t.deadline, { ...s, minDurationHours: 1 });
      const fees = feesForTender(s, t.countryCode, t.services);
      if (!fees) throw tenderError(HttpStatus.CONFLICT, 'TENDER_FEES_NOT_CONFIGURED', 'Tenders are not open in this country yet');
      const amount = roundMoney(fees.creation, t.currencyDecimals);
      const open = await tx.tenderPayment.findFirst({
        where: { tenderId: id, purpose: 'CREATION', status: { in: ['PENDING', 'RECEIPT_SUBMITTED'] } },
      });
      if (open?.status === 'RECEIPT_SUBMITTED') {
        throw tenderError(HttpStatus.CONFLICT, 'PAYMENT_UNDER_REVIEW', 'Your transfer receipt is being reviewed');
      }

      if (amount <= 0) {
        if (open) await tx.tenderPayment.update({ where: { id: open.id }, data: { status: 'CANCELLED' } });
        await this.publishTx(tx, t.id, s, 0);
        return { published: true, payment: null };
      }
      if (method === 'WALLET') {
        if (open) await tx.tenderPayment.update({ where: { id: open.id }, data: { status: 'CANCELLED' } });
        const payment = await tx.tenderPayment.create({
          data: {
            tenderId: t.id, payerId: userId, purpose: 'CREATION', method: 'WALLET', amount, currency: t.currency,
            status: 'CONFIRMED', referenceCode: TenderPaymentsService.newReferenceCode('CREATION'), reviewedAt: new Date(),
          },
        });
        const audit = await this.payments.debitWalletTx(tx, {
          userId, currency: t.currency, amount, paymentId: payment.id, tenderId: t.id,
          description: `Tender creation fee ${t.reference}`,
        });
        await tx.tenderPayment.update({ where: { id: payment.id }, data: { walletTxId: audit.transactionId } });
        audits.push(audit);
        await this.publishTx(tx, t.id, s, amount);
        return { published: true, payment: TenderPaymentsService.view(payment) };
      }
      // Bank transfer: one PENDING payment at a time; the amount is frozen on it.
      const payment = open && num(open.amount) === amount && open.currency === t.currency
        ? open
        : await (async () => {
            if (open) await tx.tenderPayment.update({ where: { id: open.id }, data: { status: 'CANCELLED' } });
            return tx.tenderPayment.create({
              data: {
                tenderId: t.id, payerId: userId, purpose: 'CREATION', method: 'BANK_TRANSFER', amount, currency: t.currency,
                referenceCode: TenderPaymentsService.newReferenceCode('CREATION'),
              },
            });
          })();
      await tx.tender.update({ where: { id: t.id }, data: { status: 'PENDING_PAYMENT', creationFee: amount } });
      return { published: false, payment: TenderPaymentsService.view(payment) };
    });
    await this.payments.announce(audits);
    if (result.published) await this.onPublished(id);
    return {
      ...result,
      bankDetails: result.published ? null : await this.payments.bankDetails(),
      tender: await this.ownerDetail(userId, id),
    };
  }

  /** DRAFT/PENDING_PAYMENT → OPEN; freezes the entry fee bidders will pay. */
  async publishTx(tx: Tx, tenderId: string, s: TenderSettings, creationFee: number) {
    const t = await tx.tender.findUniqueOrThrow({ where: { id: tenderId } });
    const fees = feesForTender(s, t.countryCode, t.services) ?? { creation: 0, entry: 0 };
    const { count } = await tx.tender.updateMany({
      where: { id: tenderId, status: { in: ['DRAFT', 'PENDING_PAYMENT'] } },
      data: {
        status: 'OPEN',
        publishedAt: new Date(),
        creationFee,
        entryFee: roundMoney(fees.entry, t.currencyDecimals),
      },
    });
    if (count !== 1) throw tenderError(HttpStatus.CONFLICT, 'TENDER_STATE', 'The tender changed meanwhile');
  }

  async onPublished(tenderId: string) {
    const t = await this.prisma.tender.findUnique({ where: { id: tenderId } });
    if (t) track('tenders.published', { userId: t.customerId, countryCode: t.countryCode, props: { tenderId } });
    if (t) await notifyTender(this.prisma, t.customerId, 'owner', t, 'published');
  }

  async cancelMyPayment(userId: string, paymentId: string) {
    const p = await this.prisma.tenderPayment.findUnique({ where: { id: paymentId } });
    if (!p || p.payerId !== userId) throw new NotFoundException('Payment not found');
    const { count } = await this.prisma.tenderPayment.updateMany({ where: { id: paymentId, status: 'PENDING' }, data: { status: 'CANCELLED' } });
    if (!count) throw tenderError(HttpStatus.CONFLICT, 'PAYMENT_STATE', 'Only an unpaid (pending) payment can be cancelled');
    if (p.purpose === 'CREATION') {
      await this.prisma.tender.updateMany({ where: { id: p.tenderId, status: 'PENDING_PAYMENT' }, data: { status: 'DRAFT' } });
    } else if (p.participantId) {
      await this.prisma.tenderParticipant.deleteMany({ where: { id: p.participantId, status: 'PENDING_PAYMENT' } });
    }
    return { cancelled: true };
  }

  // ── customer: views ──────────────────────────────────────────────────────

  async listMine(userId: string, page = 1, pageSize = 20) {
    const where = { customerId: userId };
    const [rows, total] = await Promise.all([
      this.prisma.tender.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          _count: { select: { items: true, files: true } },
          participants: { where: { status: 'JOINED' }, select: { id: true } },
          bids: { where: { status: 'SUBMITTED' }, select: { id: true } },
        },
      }),
      this.prisma.tender.count({ where }),
    ]);
    return {
      items: rows.map((t) => ({
        ...tenderTeaser(t as any),
        createdAt: t.createdAt,
        participantsCount: t.participants.length,
        bidsCount: t.bids.length,
        awardedAt: t.awardedAt,
        hidden: !!t.hiddenAt,
      })),
      total,
      page,
      pageSize,
    };
  }

  async ownerDetail(userId: string, id: string, opts: { asAdmin?: boolean } = {}) {
    const t = await this.prisma.tender.findUnique({
      where: { id },
      include: {
        items: { orderBy: { sortOrder: 'asc' } },
        files: { where: { bidId: null }, select: FILE_SELECT },
        participants: { select: { id: true, userId: true, kind: true, traderId: true, status: true, joinedAt: true } },
        bids: { include: { files: { select: FILE_SELECT } } },
        payments: { where: opts.asAdmin ? {} : { purpose: 'CREATION' }, orderBy: { createdAt: 'desc' } },
        review: true,
        customerReview: true,
      },
    });
    if (!t || (!opts.asAdmin && t.customerId !== userId)) throw new NotFoundException('Tender not found');
    const status = t.status as TenderStatus;
    const joined = t.participants.filter((p) => p.status === 'JOINED' || p.status === 'REFUNDED');
    const sealed = bidsForOwner(status, t.bids as unknown as BidRow[]);
    const region = t.regionId ? await this.prisma.region.findUnique({ where: { id: t.regionId }, select: { id: true, nameAr: true, nameEn: true } }) : null;

    let bids: unknown[] | null = null;
    /**
     * Before opening: who bid and when (name + verified badge + time), never
     * what. Null once the bids are revealed (the full bids replace them).
     */
    let sealedBids: Array<{ companyName: string; verified: boolean; submittedAt: Date }> | null = null;
    if (!sealed.revealed) {
      const envelopes = sealedEnvelopesForOwner(status, t.bids as unknown as BidRow[]);
      const cards = envelopes.length ? await this.bidderCards(t.participants) : new Map<string, unknown>();
      sealedBids = envelopes.map((e) => {
        const card = cards.get(e.participantId) as { name?: string | null; verified?: boolean } | undefined;
        return { companyName: card?.name ?? '', verified: !!card?.verified, submittedAt: e.submittedAt };
      });
    }
    if (sealed.revealed) {
      const cards = await this.bidderCards(t.participants);
      const awarded = status === 'AWARDED';
      bids = sealed.bids.map((b) => {
        const p = t.participants.find((x) => x.id === b.participantId)!;
        const isWinner = t.awardedBidId === b.id;
        // Contact details typed in a bid stay masked, except the winner's once awarded.
        const unmask = opts.asAdmin || (awarded && isWinner);
        const m = (s: string | null) => (unmask ? s : maskText(s));
        const raw = t.bids.find((x) => x.id === b.id)!;
        return {
          ...b,
          warranty: m(b.warranty),
          paymentTerms: m(b.paymentTerms),
          notes: m(b.notes),
          isWinner,
          bidder: cards.get(p.id) ?? null,
          files: raw.files.map(TenderFilesService.view),
        };
      });
    }

    const winnerContact = status === 'AWARDED' && t.awardedBidId ? await this.winnerContact(t.awardedBidId) : null;
    const limits = marketLimits();
    const rateableAt = t.awardedAt ? new Date(t.awardedAt.getTime() + limits.ratingMinDelayMs) : null;
    return {
      id: t.id,
      reference: t.reference,
      status,
      title: t.title,
      description: t.description,
      services: normalizeServices(t.services),
      countryCode: t.countryCode,
      region,
      currency: t.currency,
      currencyDecimals: t.currencyDecimals,
      deadline: t.deadline,
      siteVisitNote: t.siteVisitNote,
      sourceProjectId: t.sourceProjectId,
      scale: scaleView(t),
      /** After the award: «المشروع ماشي؟» (asked tenders.followUpDays later; either side may answer any time). */
      followUp: status === 'AWARDED'
        ? { askedAt: t.followUpAt, mine: t.ownerProgress, mineAt: t.ownerProgressAt, company: t.bidderProgress, companyAt: t.bidderProgressAt }
        : null,
      /** The winning company's rating of me (customer reliability). */
      companyReview: t.customerReview ? { rating: t.customerReview.rating, comment: t.customerReview.comment, createdAt: t.customerReview.createdAt } : null,
      creationFee: num(t.creationFee),
      entryFee: num(t.entryFee),
      createdAt: t.createdAt,
      publishedAt: t.publishedAt,
      closedAt: t.closedAt,
      closedEarly: t.closedEarly,
      awardedAt: t.awardedAt,
      cancelledAt: t.cancelledAt,
      cancelledBy: t.cancelledBy,
      cancelReason: t.cancelReason,
      expiredAt: t.expiredAt,
      hidden: !!t.hiddenAt,
      hideReason: t.hiddenAt ? t.hideReason : null,
      items: t.items.map((it) => ({ id: it.id, itemId: it.itemId, name: it.name, specs: it.specs, quantity: num(it.quantity), unit: it.unit })),
      files: t.files.map(TenderFilesService.view),
      participantsCount: joined.length,
      bidsCount: sealed.bidsCount,
      bidsRevealed: sealed.revealed,
      bids,
      sealedBids,
      awardedBidId: status === 'AWARDED' ? t.awardedBidId : null,
      winnerContact,
      payments: t.payments.map(TenderPaymentsService.view),
      review: t.review ? { rating: t.review.rating, comment: t.review.comment, createdAt: t.review.createdAt, counted: !t.review.excludedReason } : null,
      canEdit: (status === 'DRAFT' || status === 'PENDING_PAYMENT') && !t.payments.some((p) => p.purpose === 'CREATION' && (p.status === 'RECEIPT_SUBMITTED' || p.status === 'CONFIRMED')),
      canPay: (status === 'DRAFT' || status === 'PENDING_PAYMENT') && !t.hiddenAt && !t.payments.some((p) => p.purpose === 'CREATION' && p.status === 'RECEIPT_SUBMITTED'),
      canCloseEarly: status === 'OPEN' && sealed.bidsCount > 0,
      canCancel: canTransition(status, 'CANCEL'),
      canAward: status === 'CLOSED' && sealed.bidsCount > 0,
      canRate: status === 'AWARDED' && !t.review,
      rateableAt,
      /** What cancelling now would do with the fees (owner rules). */
      cancelPolicy: canTransition(status, 'CANCEL') ? cancelRefundPlan({ joinedCount: joined.filter((p) => p.status === 'JOINED').length, by: 'CUSTOMER' }) : null,
    };
  }

  /** Profile, rating and verification of each bidder (shown after close). */
  private async bidderCards(participants: Array<{ id: string; userId: string; kind: string; traderId: string | null }>) {
    const out = new Map<string, unknown>();
    const companyIds = participants.filter((p) => p.kind === 'COMPANY').map((p) => p.userId);
    const traderIds = participants.filter((p) => p.kind === 'TRADER' && p.traderId).map((p) => p.traderId!);
    const [profiles, traders] = await Promise.all([
      companyIds.length
        ? this.prisma.serviceProviderProfile.findMany({
            where: { userId: { in: companyIds } },
            select: { id: true, userId: true, displayName: true, logo: true, rating: true, ratingCount: true, yearsExperience: true, user: { select: { proVerifiedAt: true } } },
          })
        : Promise.resolve([]),
      traderIds.length
        ? this.prisma.traderProfile.findMany({
            where: { id: { in: traderIds } },
            select: { id: true, companyName: true, logo: true, rating: true, ratingCount: true, isVerified: true, companySlug: true },
          })
        : Promise.resolve([]),
    ]);
    for (const p of participants) {
      if (p.kind === 'COMPANY') {
        const pr = (profiles as any[]).find((x) => x.userId === p.userId);
        if (pr) out.set(p.id, { kind: 'COMPANY', providerId: pr.id, name: pr.displayName, logo: pr.logo, rating: pr.rating, ratingCount: pr.ratingCount, yearsExperience: pr.yearsExperience, verified: !!pr.user?.proVerifiedAt });
      } else {
        const tr = (traders as any[]).find((x) => x.id === p.traderId);
        if (tr) out.set(p.id, { kind: 'TRADER', traderId: tr.id, slug: tr.companySlug, name: tr.companyName, logo: tr.logo, rating: tr.rating, ratingCount: tr.ratingCount, verified: tr.isVerified });
      }
    }
    return out;
  }

  /** The winner's phone/WhatsApp for the owner (only once AWARDED). */
  private async winnerContact(bidId: string) {
    const bid = await this.prisma.tenderBid.findUnique({
      where: { id: bidId },
      select: { participant: { select: { userId: true, kind: true, traderId: true } } },
    });
    if (!bid) return null;
    const user = await this.prisma.user.findUnique({ where: { id: bid.participant.userId }, select: { name: true, proCompanyName: true, loginPhone: true, phone: true } });
    let trader: { companyName: string; phone: string | null; whatsappPhone: string | null } | null = null;
    if (bid.participant.kind === 'TRADER' && bid.participant.traderId) {
      trader = await this.prisma.traderProfile.findUnique({ where: { id: bid.participant.traderId }, select: { companyName: true, phone: true, whatsappPhone: true } });
    }
    const profile = bid.participant.kind === 'COMPANY'
      ? await this.prisma.serviceProviderProfile.findUnique({ where: { userId: bid.participant.userId }, select: { displayName: true } })
      : null;
    const phone = bestPhone(trader?.phone, user?.loginPhone, user?.phone);
    const whatsapp = bestPhone(trader?.whatsappPhone, user?.loginPhone, trader?.phone, user?.phone);
    return {
      name: trader?.companyName ?? profile?.displayName ?? user?.proCompanyName ?? user?.name ?? '',
      phone,
      whatsapp,
      whatsappUrl: whatsapp ? waLink(whatsapp) : null,
    };
  }

  /** The customer's phone for the winner (only once AWARDED to them). */
  private async customerContact(customerId: string) {
    const u = await this.prisma.user.findUnique({ where: { id: customerId }, select: { name: true, proCompanyName: true, loginPhone: true, phone: true } });
    const phone = bestPhone(u?.loginPhone, u?.phone);
    return { name: u?.proCompanyName ?? u?.name ?? '', phone, whatsapp: phone, whatsappUrl: phone ? waLink(phone) : null };
  }

  // ── customer: close / cancel / award / rate ──────────────────────────────

  async closeEarly(userId: string, id: string) {
    const audits: WalletAuditItem[] = [];
    const refunded: string[] = [];
    await this.prisma.$transaction(async (tx) => {
      const t = await this.payments.lockTender(tx, id);
      if (t.customerId !== userId) throw new NotFoundException('Tender not found');
      if (t.status !== 'OPEN') throw tenderError(HttpStatus.CONFLICT, 'TENDER_STATE', `The tender is ${t.status}`);
      const submitted = await tx.tenderBid.count({ where: { tenderId: id, status: 'SUBMITTED' } });
      if (!submitted) throw tenderError(HttpStatus.CONFLICT, 'TENDER_NO_BIDS', 'There are no bids yet: cancel the tender instead');
      await tx.tender.update({ where: { id }, data: { status: 'CLOSED', closedAt: new Date(), closedEarly: true } });
      refunded.push(...(await this.applyRefundPlan(tx, id, earlyClosePlan(), userId, 'closed early by the customer', audits)));
    });
    await this.payments.announce(audits);
    await this.notifyClosed(id, refunded);
    return this.ownerDetail(userId, id);
  }

  async cancelByCustomer(userId: string, id: string, reason?: string) {
    const t = await this.prisma.tender.findUnique({ where: { id }, select: { customerId: true } });
    if (!t || t.customerId !== userId) throw new NotFoundException('Tender not found');
    await this.cancelTender(id, 'CUSTOMER', userId, reason ?? null);
    return this.ownerDetail(userId, id);
  }

  /**
   * Cancels with the owner's refund rules (tender-policy cancelRefundPlan), all
   * in one transaction with the status change: refunds are never half-done.
   * Unpaid PENDING payments are voided; a receipt still under review stays in
   * the finance queue — confirming it later refunds it at once.
   */
  async cancelTender(id: string, by: 'CUSTOMER' | 'ADMIN', actorId: string, reason: string | null, adminRefundCreation?: boolean) {
    const audits: WalletAuditItem[] = [];
    const refundedParticipants: string[] = [];
    let joinedUsers: string[] = [];
    let plan = null as RefundPlan | null;
    const t = await this.prisma.$transaction(async (tx) => {
      const t = await this.payments.lockTender(tx, id);
      if (!canTransition(t.status as TenderStatus, 'CANCEL')) throw tenderError(HttpStatus.CONFLICT, 'TENDER_STATE', `A ${t.status} tender cannot be cancelled`);
      const joined = await tx.tenderParticipant.findMany({ where: { tenderId: id, status: 'JOINED' }, select: { userId: true } });
      joinedUsers = joined.map((j) => j.userId);
      plan = cancelRefundPlan({ joinedCount: joined.length, by, adminRefundCreation });
      await tx.tender.update({
        where: { id },
        data: { status: 'CANCELLED', cancelledAt: new Date(), cancelledBy: by, cancelReason: reason },
      });
      await tx.tenderPayment.updateMany({ where: { tenderId: id, status: 'PENDING' }, data: { status: 'CANCELLED' } });
      refundedParticipants.push(...(await this.applyRefundPlan(tx, id, plan, actorId, `tender cancelled (${by.toLowerCase()})`, audits)));
      return t;
    });
    await this.payments.announce(audits);
    for (const u of joinedUsers) {
      await notifyTender(this.prisma, u, 'bidder', t, refundedParticipants.length ? 'cancelledRefund' : 'cancelled');
    }
    if (by === 'ADMIN') {
      await notifyTender(this.prisma, t.customerId, 'owner', t, plan?.refundCreation ? 'adminCancelledRefund' : 'adminCancelled', { reason: reason ?? '' });
    } else if (plan?.refundCreation && num(t.creationFee) > 0) {
      await notifyTender(this.prisma, t.customerId, 'owner', t, 'creationRefunded');
    }
    return { cancelled: true, plan };
  }

  /** Applies a refund plan inside the caller's transaction; returns the refunded participant ids. */
  async applyRefundPlan(tx: Tx, tenderId: string, plan: RefundPlan, actorId: string, why: string, audits: WalletAuditItem[]): Promise<string[]> {
    if (plan.refundCreation) {
      const creation = await tx.tenderPayment.findMany({ where: { tenderId, purpose: 'CREATION', status: 'CONFIRMED' }, select: { id: true } });
      for (const p of creation) {
        const r = await this.payments.refundTx(tx, p.id, actorId, why);
        if (r.audit) audits.push(r.audit);
      }
    }
    if (plan.refundEntries === 'NONE') return [];
    const participants = await tx.tenderParticipant.findMany({
      where: { tenderId, status: 'JOINED', ...(plan.refundEntries === 'WITHOUT_BID' ? { OR: [{ bid: null }, { bid: { status: 'WITHDRAWN' } }] } : {}) },
      select: { id: true },
    });
    const refunded: string[] = [];
    for (const part of participants) {
      const pays = await tx.tenderPayment.findMany({ where: { participantId: part.id, purpose: 'ENTRY', status: 'CONFIRMED' }, select: { id: true } });
      for (const p of pays) {
        const r = await this.payments.refundTx(tx, p.id, actorId, why);
        if (r.audit) audits.push(r.audit);
      }
      await tx.tenderParticipant.update({ where: { id: part.id }, data: { status: 'REFUNDED' } });
      refunded.push(part.id);
    }
    return refunded;
  }

  /** Scheduler: an OPEN tender whose deadline passed → CLOSED (bids revealed) or EXPIRED_NO_BIDS (creation fee back). */
  async closeAtDeadline(id: string, now = new Date()) {
    const audits: WalletAuditItem[] = [];
    let outcome = null as 'CLOSED' | 'EXPIRED_NO_BIDS' | null;
    await this.prisma.$transaction(async (tx) => {
      const t = await this.payments.lockTender(tx, id);
      if (t.status !== 'OPEN' || t.deadline.getTime() > now.getTime()) return;
      const submitted = await tx.tenderBid.count({ where: { tenderId: id, status: 'SUBMITTED' } });
      const o = deadlineOutcome(submitted);
      outcome = o.status;
      await tx.tender.update({
        where: { id },
        data: o.status === 'CLOSED' ? { status: 'CLOSED', closedAt: now } : { status: 'EXPIRED_NO_BIDS', expiredAt: now },
      });
      await tx.tenderPayment.updateMany({ where: { tenderId: id, purpose: 'ENTRY', status: 'PENDING' }, data: { status: 'CANCELLED' } });
      await this.applyRefundPlan(tx, id, o.plan, t.customerId, 'deadline passed without bids', audits);
    });
    await this.payments.announce(audits);
    if (outcome === 'CLOSED') await this.notifyClosed(id, []);
    if (outcome === 'EXPIRED_NO_BIDS') {
      const t = await this.prisma.tender.findUnique({ where: { id } });
      if (t) {
        await notifyTender(this.prisma, t.customerId, 'owner', t, num(t.creationFee) > 0 ? 'expiredRefund' : 'expired');
        const joined = await this.prisma.tenderParticipant.findMany({ where: { tenderId: id, status: 'JOINED' }, select: { userId: true } });
        for (const j of joined) await notifyTender(this.prisma, j.userId, 'bidder', t, 'expiredBidder');
      }
    }
    return outcome;
  }

  private async notifyClosed(id: string, refundedParticipantIds: string[]) {
    const t = await this.prisma.tender.findUnique({
      where: { id },
      include: { participants: { select: { id: true, userId: true, status: true, bid: { select: { status: true } } } } },
    });
    if (!t) return;
    const bids = t.participants.filter((p) => p.bid?.status === 'SUBMITTED').length;
    await notifyTender(this.prisma, t.customerId, 'owner', t, 'closedOwner', { count: bids });
    for (const p of t.participants) {
      if (p.status === 'PENDING_PAYMENT') continue;
      const key = refundedParticipantIds.includes(p.id) ? 'closedEarlyRefund' : p.bid?.status === 'SUBMITTED' ? 'closedBidder' : null;
      if (key) await notifyTender(this.prisma, p.userId, 'bidder', t, key);
    }
  }

  async award(userId: string, id: string, bidId: string) {
    let winnerUserId = '';
    const t = await this.prisma.$transaction(async (tx) => {
      const t = await this.payments.lockTender(tx, id);
      if (t.customerId !== userId) throw new NotFoundException('Tender not found');
      if (t.status !== 'CLOSED') throw tenderError(HttpStatus.CONFLICT, 'TENDER_STATE', `The tender is ${t.status}`);
      const bid = await tx.tenderBid.findUnique({ where: { id: bidId }, include: { participant: true } });
      if (!bid || bid.tenderId !== id || bid.status !== 'SUBMITTED') throw tenderError(HttpStatus.BAD_REQUEST, 'BID_INVALID', 'Choose one of the submitted bids');
      winnerUserId = bid.participant.userId;
      let revealId: string | null = null;
      if (bid.participant.kind === 'COMPANY') {
        // Recorded as a provider contact reveal: the provider profile's rating flow keys on it.
        const profile = await tx.serviceProviderProfile.findUnique({ where: { userId: bid.participant.userId }, select: { id: true } });
        if (profile) {
          const reveal = await tx.serviceContactReveal.create({ data: { userId, providerId: profile.id, reviewRequestedAt: new Date() } });
          revealId = reveal.id;
        }
      }
      await tx.tender.update({ where: { id }, data: { status: 'AWARDED', awardedBidId: bidId, awardedAt: new Date(), winnerRevealId: revealId } });
      return t;
    });
    track('tenders.awarded', { userId, countryCode: t.countryCode, props: { tenderId: id } });
    const parts = await this.prisma.tenderParticipant.findMany({ where: { tenderId: id, status: { in: ['JOINED', 'REFUNDED'] } }, select: { userId: true } });
    for (const p of parts) {
      await notifyTender(this.prisma, p.userId, 'bidder', t, p.userId === winnerUserId ? 'awardedWinner' : 'awardedOther');
    }
    return this.ownerDetail(userId, id);
  }

  async review(userId: string, id: string, rating: number, comment?: string) {
    const t = await this.prisma.tender.findUnique({ where: { id }, include: { review: true } });
    if (!t || t.customerId !== userId) throw new NotFoundException('Tender not found');
    if (t.status !== 'AWARDED' || !t.awardedBidId || !t.awardedAt) throw tenderError(HttpStatus.CONFLICT, 'TENDER_STATE', 'Only an awarded tender can be rated');
    if (t.review) throw tenderError(HttpStatus.CONFLICT, 'ALREADY_RATED', 'You already rated this tender');
    const bid = await this.prisma.tenderBid.findUniqueOrThrow({ where: { id: t.awardedBidId }, include: { participant: true } });
    const winner = bid.participant;
    const [rater, winnerUser, trader] = await Promise.all([
      this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { id: true, createdAt: true, proVerifiedAt: true, loginPhone: true, phone: true } }),
      this.prisma.user.findUnique({ where: { id: winner.userId }, select: { loginPhone: true, phone: true } }),
      winner.traderId ? this.prisma.traderProfile.findUnique({ where: { id: winner.traderId }, select: { phone: true, whatsappPhone: true } }) : Promise.resolve(null),
    ]);
    const decision = ratingDecision(
      {
        now: new Date(),
        revealedAt: t.awardedAt,
        rater: { id: rater.id, createdAt: rater.createdAt, proVerifiedAt: rater.proVerifiedAt, phones: [rater.loginPhone, rater.phone] },
        trader: { userId: winner.userId, phones: [winnerUser?.loginPhone, winnerUser?.phone, trader?.phone, trader?.whatsappPhone] },
      },
      marketLimits(),
    );
    if (decision.allowed === false) {
      const code = decision.reason === 'TOO_SOON' ? 'RATING_TOO_SOON' : decision.reason === 'OWN_TRADER' ? 'RATING_OWN_TRADER' : 'RATING_SAME_PHONE';
      throw tenderError(HttpStatus.FORBIDDEN, code, 'You cannot rate this company now', decision.retryAt ? { retryAt: decision.retryAt } : {});
    }
    try {
      await this.prisma.tenderReview.create({
        data: { tenderId: id, customerId: userId, bidderUserId: winner.userId, rating, comment: comment ?? null, excludedReason: decision.excludedReason },
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') throw tenderError(HttpStatus.CONFLICT, 'ALREADY_RATED', 'You already rated this tender');
      throw err;
    }
    // Mirror into the public rating the bidder already has.
    await this.mirrorRating(t, winner, userId, rating, comment ?? null, decision.excludedReason).catch((err) =>
      this.logger.warn(`Tender ${id}: rating mirror failed: ${(err as Error).message}`),
    );
    return { rated: true, counted: !decision.excludedReason };
  }

  private async mirrorRating(
    t: { id: string; winnerRevealId: string | null },
    winner: { userId: string; kind: string; traderId: string | null },
    userId: string,
    rating: number,
    comment: string | null,
    excludedReason: string | null,
  ) {
    if (winner.kind === 'COMPANY' && t.winnerRevealId) {
      const profile = await this.prisma.serviceProviderProfile.findUnique({ where: { userId: winner.userId }, select: { id: true } });
      if (!profile) return;
      await this.prisma.serviceProviderReview.create({
        data: { providerId: profile.id, userId, revealId: t.winnerRevealId, rating, comment, excludedReason },
      });
      const rows = await this.prisma.serviceProviderReview.findMany({
        where: { providerId: profile.id },
        select: { userId: true, rating: true, createdAt: true, isPublic: true, excludedReason: true },
      });
      const agg = aggregateRatings(rows);
      await this.prisma.serviceProviderProfile.update({ where: { id: profile.id }, data: { rating: agg.average, ratingCount: agg.count } });
    } else if (winner.kind === 'TRADER' && winner.traderId) {
      await this.prisma.review.create({ data: { userId, traderId: winner.traderId, rating, comment, excludedReason } });
      const rows = await this.prisma.review.findMany({
        where: { traderId: winner.traderId },
        select: { userId: true, rating: true, createdAt: true, isPublic: true, excludedReason: true },
      });
      const agg = aggregateRatings(rows);
      await this.prisma.traderProfile.update({ where: { id: winner.traderId }, data: { rating: agg.average, ratingCount: agg.count } });
    }
  }

  // ── customer seriousness, follow-up, company → customer rating ───────────

  /** Per customer: tender history and award rate («نسبة الترسية»), cancellations, reliability (companies' ratings). */
  async customerRecords(customerIds: string[], now = new Date()) {
    const ids = [...new Set(customerIds)];
    const out = new Map<string, ReturnType<typeof customerTenderRecord> & { reliability: ReturnType<typeof customerReliability>; memberSince: Date | null }>();
    if (!ids.length) return out;
    const [rows, reviews, users] = await Promise.all([
      this.prisma.tender.findMany({ where: { customerId: { in: ids }, publishedAt: { not: null } }, select: { customerId: true, status: true, publishedAt: true, closedAt: true, cancelledBy: true }, take: 5000 }),
      this.prisma.tenderCustomerReview.findMany({ where: { customerId: { in: ids } }, select: { customerId: true, rating: true } }),
      this.prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, createdAt: true } }),
    ]);
    for (const id of ids) {
      out.set(id, {
        ...customerTenderRecord(rows.filter((r) => r.customerId === id).map((r) => ({ ...r, status: r.status as TenderStatus })), now),
        reliability: customerReliability(reviews.filter((r) => r.customerId === id).map((r) => r.rating)),
        memberSince: users.find((u) => u.id === id)?.createdAt ?? null,
      });
    }
    return out;
  }

  private async joinedCounts(tenderIds: string[]) {
    if (!tenderIds.length) return new Map<string, number>();
    const rows = await this.prisma.tenderParticipant.groupBy({ by: ['tenderId'], where: { tenderId: { in: tenderIds }, status: { in: ['JOINED', 'REFUNDED'] } }, _count: { _all: true } });
    return new Map(rows.map((r) => [r.tenderId, r._count._all]));
  }

  /** «المشروع ماشي؟»: the owner's answer (any time after the award). */
  async ownerProgress(userId: string, id: string, status: TenderProgress) {
    const r = await this.prisma.tender.updateMany({ where: { id, customerId: userId, status: 'AWARDED' }, data: { ownerProgress: status, ownerProgressAt: new Date() } });
    if (r.count !== 1) throw tenderError(HttpStatus.CONFLICT, 'TENDER_STATE', 'Only an awarded tender can be followed up');
    return this.ownerDetail(userId, id);
  }

  /** The awarded company (bidder user) of a tender, or 403. */
  private async requireWinner(userId: string, id: string) {
    const t = await this.prisma.tender.findUnique({ where: { id } });
    if (!t || t.status !== 'AWARDED' || !t.awardedBidId) throw new NotFoundException('Tender not found');
    const bid = await this.prisma.tenderBid.findUnique({ where: { id: t.awardedBidId }, select: { participant: { select: { userId: true } } } });
    if (bid?.participant.userId !== userId) throw tenderError(HttpStatus.FORBIDDEN, 'TENDER_NOT_WINNER', 'Only the awarded company can do this');
    return t;
  }

  async bidderProgress(userId: string, id: string, status: TenderProgress) {
    await this.requireWinner(userId, id);
    await this.prisma.tender.update({ where: { id }, data: { bidderProgress: status, bidderProgressAt: new Date() } });
    return this.bidderDetail(userId, id);
  }

  /** The winner rates the customer (24 h after the award, once): shown to companies as customer reliability. */
  async rateCustomer(userId: string, id: string, rating: number, comment?: string) {
    const t = await this.requireWinner(userId, id);
    if (t.awardedAt && Date.now() - t.awardedAt.getTime() < marketLimits().ratingMinDelayMs) {
      throw tenderError(HttpStatus.FORBIDDEN, 'RATING_TOO_SOON', 'You can rate the customer 24 hours after the award', {
        retryAt: new Date(t.awardedAt.getTime() + marketLimits().ratingMinDelayMs),
      });
    }
    try {
      await this.prisma.tenderCustomerReview.create({ data: { tenderId: id, customerId: t.customerId, bidderUserId: userId, rating, comment: comment ?? null } });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') throw tenderError(HttpStatus.CONFLICT, 'ALREADY_RATED', 'You already rated this customer');
      throw err;
    }
    return this.bidderDetail(userId, id);
  }

  // ── bidders ──────────────────────────────────────────────────────────────

  async eligibility(userId: string) {
    const [company, trader] = await Promise.all([
      isVerifiedCompanyProvider(this.prisma as any, userId),
      this.prisma.traderProfile.findUnique({
        where: { userId },
        select: { id: true, isActive: true, marketMutedAt: true, marketMutedUntil: true, anonymizedAt: true, countryCode: true, isCabinManufacturer: true, isSupplier: true },
      }),
    ]);
    const now = new Date();
    // A factory-only business (no parts supply) bids on cabin requests, not supply tenders.
    const supplier = trader && trader.isSupplier !== false ? trader : null;
    const anySupply = bidderKind({ verifiedCompany: company, trader: supplier }, { hasSupply: true }, now);
    const factory = bidderKind({ verifiedCompany: company, trader }, { hasSupply: false, cabin: true }, now) === 'TRADER';
    const profile = company
      ? await this.prisma.serviceProviderProfile.findUnique({ where: { userId }, select: { countryCode: true } })
      : null;
    return {
      company,
      trader: anySupply === 'TRADER',
      /** Traders only see tenders that want SUPPLY. */
      supplyOnly: !company && anySupply === 'TRADER',
      /** A cabin factory: bids on cabin requests for quotes only (free). */
      factory,
      eligible: !!anySupply || factory,
      countryCode: profile?.countryCode ?? trader?.countryCode ?? null,
      traderId: trader?.id ?? null,
    };
  }

  private async requireBidder(userId: string, tender: { hasSupply: boolean; services: unknown }) {
    const e = await this.eligibility(userId);
    const trader = e.traderId
      ? await this.prisma.traderProfile.findUnique({ where: { id: e.traderId }, select: { isActive: true, marketMutedAt: true, marketMutedUntil: true, anonymizedAt: true, isCabinManufacturer: true, isSupplier: true } })
      : null;
    const cabin = isCabinTender(tender.services);
    const bidder = cabin || trader?.isSupplier !== false ? trader : null;
    const kind = bidderKind({ verifiedCompany: e.company, trader: bidder }, { hasSupply: tender.hasSupply, cabin }, new Date());
    if (!kind) {
      throw tenderError(HttpStatus.FORBIDDEN, 'TENDER_NOT_ELIGIBLE', cabin
        ? 'Only cabin factories can send offers on this cabin design'
        : tender.hasSupply
        ? 'Only verified companies and approved parts traders can join this tender'
        : 'Only verified installation/maintenance companies can join tenders');
    }
    return { kind, traderId: kind === 'TRADER' ? e.traderId : null };
  }

  async browse(userId: string, q: { countryCode?: string; service?: string; regionId?: string; page?: number; pageSize?: number }) {
    const e = await this.eligibility(userId);
    if (!e.eligible) throw tenderError(HttpStatus.FORBIDDEN, 'TENDER_NOT_ELIGIBLE', 'Only verified companies can browse tenders');
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? 20;
    const countryCode = q.countryCode ?? e.countryCode ?? undefined;
    const where: Prisma.TenderWhereInput = {
      status: 'OPEN',
      hiddenAt: null,
      deadline: { gt: new Date() },
      customerId: { not: userId },
      ...(countryCode ? { countryCode } : {}),
      ...(q.regionId ? { regionId: q.regionId } : {}),
      // Who sees what: companies everything but cabin requests, parts traders SUPPLY
      // tenders, cabin factories the cabin requests for quotes.
      AND: [{ OR: this.bidderScopes(e) }],
      ...(q.service && normalizeService(q.service)
        ? { OR: storedServiceVariants(normalizeService(q.service)!).map((v) => ({ services: { array_contains: [v] } })) }
        : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.tender.findMany({
        where,
        orderBy: { deadline: 'asc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: { _count: { select: { items: true, files: true } }, participants: { where: { userId }, select: { status: true } } },
      }),
      this.prisma.tender.count({ where }),
    ]);
    const regions = await this.regionNames(rows.map((r) => r.regionId));
    const [records, joinedCounts] = await Promise.all([this.customerRecords(rows.map((r) => r.customerId)), this.joinedCounts(rows.map((r) => r.id))]);
    return {
      items: rows.map((t) => ({
        ...bidderTeaser(t),
        region: t.regionId ? regions.get(t.regionId) ?? null : null,
        myStatus: t.participants[0]?.status ?? null,
        companiesJoined: joinedCounts.get(t.id) ?? 0,
        customer: records.get(t.customerId) ?? null,
      })),
      total,
      page,
      pageSize,
      countryCode: countryCode ?? null,
    };
  }

  private bidderScopes(e: { company: boolean; trader: boolean; factory: boolean }): Prisma.TenderWhereInput[] {
    const cabin: Prisma.TenderWhereInput = { services: { array_contains: [CABIN_TENDER_SLUG] } };
    const scopes: Prisma.TenderWhereInput[] = [];
    if (e.company) scopes.push({ NOT: cabin });
    else if (e.trader) scopes.push({ hasSupply: true, NOT: cabin });
    if (e.factory) scopes.push(cabin);
    return scopes.length ? scopes : [{ id: '' }];
  }

  async myParticipations(userId: string) {
    const rows = await this.prisma.tenderParticipant.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: {
        bid: { select: { id: true, status: true, updatedAt: true } },
        tender: { include: { _count: { select: { items: true, files: true } } } },
      },
    });
    const regions = await this.regionNames(rows.map((r) => r.tender.regionId));
    return {
      items: rows.map((p) => ({
        ...bidderTeaser(p.tender),
        region: p.tender.regionId ? regions.get(p.tender.regionId) ?? null : null,
        myStatus: p.status,
        myBid: p.bid ? { status: p.bid.status, updatedAt: p.bid.updatedAt } : null,
        won: p.tender.status === 'AWARDED' && !!p.bid && p.tender.awardedBidId === p.bid.id,
      })),
    };
  }

  private async regionNames(ids: Array<string | null>) {
    const list = [...new Set(ids.filter(Boolean) as string[])];
    const rows = list.length ? await this.prisma.region.findMany({ where: { id: { in: list } }, select: { id: true, nameAr: true, nameEn: true } }) : [];
    return new Map(rows.map((r) => [r.id, r]));
  }

  /** Teaser for anyone eligible; the full file (masked contacts) once joined. */
  async bidderDetail(userId: string, id: string) {
    const t = await this.prisma.tender.findUnique({
      where: { id },
      include: { _count: { select: { items: true, files: true } } },
    });
    if (!t || t.customerId === userId) throw new NotFoundException('Tender not found');
    const participant = await this.prisma.tenderParticipant.findUnique({
      where: { tenderId_userId: { tenderId: id, userId } },
      include: { bid: { include: { files: { select: FILE_SELECT } } } },
    });
    const region = t.regionId ? await this.prisma.region.findUnique({ where: { id: t.regionId }, select: { id: true, nameAr: true, nameEn: true } }) : null;
    const [records, joinedCounts] = await Promise.all([this.customerRecords([t.customerId]), this.joinedCounts([t.id])]);
    // Richer teaser: scale, companies already in, and the customer's seriousness (history, award rate, reliability).
    const teaser = { ...bidderTeaser(t), region, companiesJoined: joinedCounts.get(t.id) ?? 0, customer: records.get(t.customerId) ?? null };
    const status = t.status as TenderStatus;

    if (!participant || participant.status === 'PENDING_PAYMENT') {
      // Not joined: only open, visible tenders, and only to eligible bidders.
      if (status !== 'OPEN' || t.hiddenAt) throw new NotFoundException('Tender not found');
      const e = await this.eligibility(userId);
      const kind = !e.eligible
        ? null
        : isCabinTender(t.services)
          ? (e.factory ? 'TRADER' : null)
          : e.company
            ? 'COMPANY'
            : t.hasSupply && e.trader
              ? 'TRADER'
              : null;
      const pending = participant
        ? await this.prisma.tenderPayment.findFirst({ where: { participantId: participant.id, status: { in: ['PENDING', 'RECEIPT_SUBMITTED', 'REJECTED'] } }, orderBy: { createdAt: 'desc' } })
        : null;
      return {
        joined: false,
        teaser,
        eligible: !!kind,
        canJoin: !!kind && biddingOpen({ status, deadline: t.deadline, hiddenAt: t.hiddenAt }, new Date()) && pending?.status !== 'RECEIPT_SUBMITTED',
        pendingPayment: pending ? TenderPaymentsService.view(pending) : null,
      };
    }

    const items = await this.prisma.tenderItem.findMany({ where: { tenderId: id }, orderBy: { sortOrder: 'asc' } });
    const files = await this.prisma.tenderFile.findMany({ where: { tenderId: id, bidId: null }, select: FILE_SELECT });
    const awardedToMe = status === 'AWARDED' && !!participant.bid && t.awardedBidId === participant.bid.id;
    return {
      joined: true,
      teaser,
      participantStatus: participant.status,
      tender: {
        ...teaser,
        description: maskText(t.description),
        siteVisitNote: maskText(t.siteVisitNote),
        items: items.map((it) => ({ id: it.id, name: maskText(it.name) ?? '', specs: maskText(it.specs), quantity: num(it.quantity), unit: it.unit })),
        files: files.map(TenderFilesService.view),
        closedAt: t.closedAt,
        awardedAt: t.awardedAt,
        cancelledAt: t.cancelledAt,
      },
      myBid: participant.bid
        ? { ...bidForBidder(participant.bid as unknown as BidRow, participant.id), files: participant.bid.files.map(TenderFilesService.view) }
        : null,
      canBid: participant.status === 'JOINED' && biddingOpen({ status, deadline: t.deadline, hiddenAt: t.hiddenAt }, new Date()),
      outcome: status === 'AWARDED' ? (awardedToMe ? 'WON' : 'LOST') : status === 'CANCELLED' ? 'CANCELLED' : status === 'EXPIRED_NO_BIDS' ? 'EXPIRED' : null,
      customerContact: awardedToMe ? await this.customerContact(t.customerId) : null,
      /** Winner only: «المشروع ماشي؟» and my rating of the customer. */
      followUp: awardedToMe ? { askedAt: t.followUpAt, mine: t.bidderProgress, mineAt: t.bidderProgressAt, customer: t.ownerProgress, customerAt: t.ownerProgressAt } : null,
      myCustomerReview: awardedToMe
        ? await this.prisma.tenderCustomerReview.findUnique({ where: { tenderId: t.id }, select: { rating: true, comment: true, createdAt: true } })
        : null,
      canRateCustomer: awardedToMe && !!t.awardedAt && Date.now() - t.awardedAt.getTime() >= marketLimits().ratingMinDelayMs,
    };
  }

  async join(userId: string, id: string, method: 'WALLET' | 'BANK_TRANSFER') {
    const pre = await this.prisma.tender.findUnique({ where: { id }, select: { hasSupply: true, services: true, customerId: true } });
    if (!pre || pre.customerId === userId) throw new NotFoundException('Tender not found');
    const who = await this.requireBidder(userId, pre);
    const audits: WalletAuditItem[] = [];
    const result = await this.prisma.$transaction(async (tx) => {
      const t = await this.payments.lockTender(tx, id);
      if (!biddingOpen({ status: t.status as TenderStatus, deadline: t.deadline, hiddenAt: t.hiddenAt }, new Date())) {
        throw tenderError(HttpStatus.CONFLICT, 'TENDER_NOT_OPEN', 'This tender is not accepting companies');
      }
      let part = await tx.tenderParticipant.findUnique({ where: { tenderId_userId: { tenderId: id, userId } } });
      if (part && part.status !== 'PENDING_PAYMENT') throw tenderError(HttpStatus.CONFLICT, 'ALREADY_JOINED', 'You already joined this tender');
      if (!part) part = await tx.tenderParticipant.create({ data: { tenderId: id, userId, kind: who.kind, traderId: who.traderId } });
      const open = await tx.tenderPayment.findFirst({ where: { participantId: part.id, status: { in: ['PENDING', 'RECEIPT_SUBMITTED'] } } });
      if (open?.status === 'RECEIPT_SUBMITTED') throw tenderError(HttpStatus.CONFLICT, 'PAYMENT_UNDER_REVIEW', 'Your transfer receipt is being reviewed');
      const amount = num(t.entryFee);
      const joinNow = async () => {
        await tx.tenderParticipant.update({ where: { id: part!.id }, data: { status: 'JOINED', joinedAt: new Date() } });
      };
      if (amount <= 0) {
        if (open) await tx.tenderPayment.update({ where: { id: open.id }, data: { status: 'CANCELLED' } });
        await joinNow();
        return { joined: true, payment: null, tender: t };
      }
      if (method === 'WALLET') {
        if (open) await tx.tenderPayment.update({ where: { id: open.id }, data: { status: 'CANCELLED' } });
        const payment = await tx.tenderPayment.create({
          data: {
            tenderId: id, participantId: part.id, payerId: userId, purpose: 'ENTRY', method: 'WALLET', amount, currency: t.currency,
            status: 'CONFIRMED', referenceCode: TenderPaymentsService.newReferenceCode('ENTRY'), reviewedAt: new Date(),
          },
        });
        const audit = await this.payments.debitWalletTx(tx, { userId, currency: t.currency, amount, paymentId: payment.id, tenderId: id, description: `Tender entry fee ${t.reference}` });
        await tx.tenderPayment.update({ where: { id: payment.id }, data: { walletTxId: audit.transactionId } });
        audits.push(audit);
        await joinNow();
        return { joined: true, payment: TenderPaymentsService.view(payment), tender: t };
      }
      const payment = open ?? (await tx.tenderPayment.create({
        data: {
          tenderId: id, participantId: part.id, payerId: userId, purpose: 'ENTRY', method: 'BANK_TRANSFER', amount, currency: t.currency,
          referenceCode: TenderPaymentsService.newReferenceCode('ENTRY'),
        },
      }));
      return { joined: false, payment: TenderPaymentsService.view(payment), tender: t };
    });
    await this.payments.announce(audits);
    if (result.joined) await notifyTender(this.prisma, result.tender.customerId, 'owner', result.tender, 'companyJoined');
    return {
      joined: result.joined,
      payment: result.payment,
      bankDetails: result.joined ? null : await this.payments.bankDetails(),
      detail: await this.bidderDetail(userId, id),
    };
  }

  async submitBid(userId: string, id: string, dto: SubmitBidDto) {
    let first = false;
    const t = await this.prisma.$transaction(async (tx) => {
      // The deadline sweep takes the same lock: a bid either lands before close or is refused.
      const t = await this.payments.lockTender(tx, id);
      const part = await tx.tenderParticipant.findUnique({ where: { tenderId_userId: { tenderId: id, userId } }, include: { bid: true } });
      if (!part || part.status !== 'JOINED') throw tenderError(HttpStatus.FORBIDDEN, 'TENDER_NOT_JOINED', 'Join the tender before bidding');
      if (!biddingOpen({ status: t.status as TenderStatus, deadline: t.deadline, hiddenAt: t.hiddenAt }, new Date())) {
        throw tenderError(HttpStatus.CONFLICT, 'TENDER_NOT_OPEN', 'Bidding is closed');
      }
      const services = normalizeServices(t.services);
      // Breakdown keys are the canonical services (slugs, SUPPLY, OTHER); legacy values are mapped.
      for (const b of dto.breakdown ?? []) {
        const key = normalizeService(b.service);
        if (!key || !services.includes(key)) throw tenderError(HttpStatus.BAD_REQUEST, 'BID_SERVICE', `The tender does not ask for ${b.service}`);
        b.service = key;
      }
      if (dto.lines?.length) {
        const itemIds = new Set((await tx.tenderItem.findMany({ where: { tenderId: id }, select: { id: true } })).map((i) => i.id));
        if (dto.lines.some((l) => !itemIds.has(l.tenderItemId))) throw tenderError(HttpStatus.BAD_REQUEST, 'BID_LINE', 'Unknown tender line');
      }
      const d = t.currencyDecimals;
      const data = {
        totalAmount: roundMoney(dto.totalAmount, d),
        breakdown: dto.breakdown?.length ? dto.breakdown.map((b) => ({ service: b.service, amount: roundMoney(b.amount, d), ...(b.note ? { note: b.note } : {}) })) : Prisma.DbNull,
        lines: dto.lines?.length ? dto.lines.map((l) => ({ tenderItemId: l.tenderItemId, unitPrice: roundMoney(l.unitPrice, d) })) : Prisma.DbNull,
        executionDays: dto.executionDays ?? null,
        warranty: dto.warranty ?? null,
        paymentTerms: dto.paymentTerms ?? null,
        notes: dto.notes ?? null,
        status: 'SUBMITTED' as const,
        withdrawnAt: null,
      };
      first = !part.bid;
      const bid = part.bid
        ? await tx.tenderBid.update({ where: { id: part.bid.id }, data })
        : await tx.tenderBid.create({ data: { ...data, tenderId: id, participantId: part.id } });
      if (dto.attachments !== undefined) {
        const fileIds = await this.files.resolveOwn(tx, userId, dto.attachments, { bidId: bid.id });
        await this.files.setFiles(tx, { bidId: bid.id }, fileIds);
      }
      return t;
    });
    // No amount in the notice: bids are sealed.
    if (first) track('tenders.bid_submitted', { userId, countryCode: t.countryCode, props: { tenderId: id } });
    if (first) await notifyTender(this.prisma, t.customerId, 'owner', t, 'bidReceived');
    return this.bidderDetail(userId, id);
  }

  async withdrawBid(userId: string, id: string) {
    await this.prisma.$transaction(async (tx) => {
      const t = await this.payments.lockTender(tx, id);
      const part = await tx.tenderParticipant.findUnique({ where: { tenderId_userId: { tenderId: id, userId } }, include: { bid: true } });
      if (!part?.bid || part.bid.status !== 'SUBMITTED') throw tenderError(HttpStatus.CONFLICT, 'BID_STATE', 'No bid to withdraw');
      if (!biddingOpen({ status: t.status as TenderStatus, deadline: t.deadline, hiddenAt: t.hiddenAt }, new Date())) {
        throw tenderError(HttpStatus.CONFLICT, 'TENDER_NOT_OPEN', 'Bidding is closed');
      }
      await tx.tenderBid.update({ where: { id: part.bid.id }, data: { status: 'WITHDRAWN', withdrawnAt: new Date() } });
    });
    return this.bidderDetail(userId, id);
  }

  // ── finance/admin: payment decisions (also used by the admin service) ────

  /**
   * Confirms a transfer receipt and applies it in the same transaction: the
   * tender is published / the company joins, or — if that is no longer
   * possible (cancelled, deadline passed, hidden) — the fee is refunded at once.
   */
  async confirmPayment(paymentId: string, adminId: string) {
    const s = await this.settings();
    const audits: WalletAuditItem[] = [];
    let effect = 'REFUNDED' as 'PUBLISHED' | 'JOINED' | 'REFUNDED' | 'REFUND_DUE';
    const payment = await this.prisma.$transaction(async (tx) => {
      const pre = await tx.tenderPayment.findUnique({ where: { id: paymentId }, select: { tenderId: true } });
      if (!pre) throw new NotFoundException('Payment not found');
      const t = await this.payments.lockTender(tx, pre.tenderId);
      await (tx as any).$queryRaw(Prisma.sql`SELECT id FROM tender_payments WHERE id = ${paymentId} FOR UPDATE`);
      const p = await tx.tenderPayment.findUniqueOrThrow({ where: { id: paymentId } });
      if (p.status !== 'RECEIPT_SUBMITTED' || !p.proofImageUrl) throw tenderError(HttpStatus.CONFLICT, 'PAYMENT_STATE', `Payment must have a submitted receipt (status: ${p.status})`);
      await tx.tenderPayment.update({ where: { id: p.id }, data: { status: 'CONFIRMED', reviewedById: adminId, reviewedAt: new Date() } });
      const now = new Date();
      if (p.purpose === 'CREATION') {
        const publishable = (t.status === 'PENDING_PAYMENT' || t.status === 'DRAFT') && !t.hiddenAt && t.deadline.getTime() > now.getTime() + 3_600_000;
        if (publishable) {
          await this.publishTx(tx, t.id, s, num(p.amount));
          effect = 'PUBLISHED';
        } else {
          const r = await this.payments.refundTx(tx, p.id, adminId, 'tender could not be published');
          if (r.audit) audits.push(r.audit);
          effect = r.status === 'REFUND_DUE' ? 'REFUND_DUE' : 'REFUNDED';
          // A deadline that passed while finance reviewed: back to draft so the customer can fix it and pay again.
          if (t.status === 'PENDING_PAYMENT') await tx.tender.update({ where: { id: t.id }, data: { status: 'DRAFT' } });
        }
      } else {
        const ok = p.participantId && biddingOpen({ status: t.status as TenderStatus, deadline: t.deadline, hiddenAt: t.hiddenAt }, now);
        const joined = ok ? await tx.tenderParticipant.updateMany({ where: { id: p.participantId!, status: 'PENDING_PAYMENT' }, data: { status: 'JOINED', joinedAt: now } }) : { count: 0 };
        if (joined.count === 1) effect = 'JOINED';
        else {
          const r = await this.payments.refundTx(tx, p.id, adminId, 'tender no longer open');
          if (r.audit) audits.push(r.audit);
          effect = r.status === 'REFUND_DUE' ? 'REFUND_DUE' : 'REFUNDED';
        }
      }
      return { ...p, tender: t };
    });
    await this.payments.announce(audits);
    const t = payment.tender;
    if (effect === 'PUBLISHED') await this.onPublished(t.id);
    else if (effect === 'JOINED') {
      await notifyTender(this.prisma, payment.payerId, 'bidder', t, 'joinConfirmed');
      await notifyTender(this.prisma, t.customerId, 'owner', t, 'companyJoined');
    } else {
      await notifyTender(this.prisma, payment.payerId, payment.purpose === 'CREATION' ? 'owner' : 'bidder', t, 'paymentRefundedLate');
    }
    return { confirmed: true, effect };
  }

  async rejectPayment(paymentId: string, adminId: string, reason: string) {
    const p = await this.prisma.tenderPayment.findUnique({ where: { id: paymentId }, include: { tender: true } });
    if (!p) throw new NotFoundException('Payment not found');
    const { count } = await this.prisma.tenderPayment.updateMany({
      where: { id: paymentId, status: { in: ['PENDING', 'RECEIPT_SUBMITTED'] } },
      data: { status: 'REJECTED', reviewedById: adminId, reviewedAt: new Date(), rejectionReason: reason },
    });
    if (!count) throw tenderError(HttpStatus.CONFLICT, 'PAYMENT_STATE', 'This payment can no longer be rejected');
    await notifyTender(this.prisma, p.payerId, p.purpose === 'CREATION' ? 'owner' : 'bidder', p.tender, 'paymentRejected', { reason });
    return { rejected: true };
  }

  assertAdmin(role: string | undefined) {
    if (role !== 'ADMIN' && role !== 'FINANCE') throw new ForbiddenException();
  }
}
