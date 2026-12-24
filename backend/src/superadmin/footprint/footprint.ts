import { Prisma } from '@prisma/client';
import { aggregateRatings } from '../../open-market/market-policy';
import { collectUserMedia, storageLocation } from '../../users/account-anonymizer';
import { PurgeCounts, PurgeTx, pruneCounts } from '../purge.types';
import { EVENT_REFS, NOTICE_REFS } from './events';
import { CHAT, DELETE_REFS, DELETE_WITH, PHONE, RELEASE_REFS } from './refs';
import { modelInfo } from './schema';

/**
 * Everything an account leaves in the tables that name it without a foreign
 * key (refs.ts), plus its usage events, the notices about its things and its
 * private files.
 *
 * Used twice: by the permanent delete of a user, trader or order (targets/),
 * and by the clean-up of what older deletes left behind (leftovers.service.ts).
 * Both collect ids first and delete by primary key, so the preview counts are
 * the rows that go and no other row is locked.
 */
export interface Footprint {
  /** Ids that vanish, or already vanished, per model (and the phone numbers and chats of PHONE and CHAT). */
  gone: Ids;
  /** Existing rows that go, per model. */
  rows: Ids;
  /** Other people's rows that stop naming something that is gone. */
  released: Array<{ model: string; column: string; ids: string[] }>;
  events: string[];
  notices: string[];
  assets: string[];
  /** Objects to remove from storage once the transaction has committed. */
  files: StoredFile[];
  /** Remaining accounts whose stored averages and counters included this one. */
  recount: Recount;
}

export type Ids = Map<string, Set<string>>;
export interface StoredFile {
  key: string;
  visibility: 'public' | 'private';
}
export interface Recount {
  traders: string[];
  providers: string[];
  sellers: string[];
  requests: string[];
  jobs: string[];
  listings: string[];
}

export interface FootprintStart {
  /** Rows that exist and are being deleted: MySQL's own cascades are followed from them. */
  live?: Record<string, string[]>;
  /** Ids that rows still name although nothing has them any more. */
  missing?: Record<string, string[]>;
  phones?: Array<string | null | undefined>;
}

/** Removed by the database with the account, and nothing loose points at them (refs.spec.ts checks it). */
export const NOT_FOLLOWED = new Set([
  'Address', 'BusinessMember', 'CabinDesign', 'CabinDoorStyle', 'CabinFloorOption', 'CabinManufacturerOptionPrice', 'CabinMaterial',
  'CabinPricingProfile', 'ChatConversation', 'DeviceToken', 'ExternalAccountLink', 'Favorite', 'FoundingSlot', 'IntegrationRfqOrigin',
  'ItemRequest', 'Notification', 'PartRequestCategory', 'PartRequestDispatch', 'ServiceJobDispatch', 'ServiceProviderBrand',
  'ServiceProviderRegion', 'ServiceProviderService', 'SupplierListing', 'SupportTicket', 'TotpRecoveryCode', 'TraderCategory',
  'TraderLinkUse', 'TraderMonthlyReport', 'TraderSection', 'TraderServedCountry',
]);

/** One-time codes and hashes: of no use in an archive. */
const NOT_ARCHIVED = new Set(['PhoneOtp', 'LoginLink', 'EmailVerificationCode', 'IntegrationLinkChallenge']);
/** Beyond this the archive keeps a daily summary of the usage events instead of each one. */
const EVENTS_ARCHIVED = 50_000;

/** The line of the preview each model is counted under. */
export const COUNT_AS: Readonly<Record<string, string>> = {
  PartRequest: 'partRequests',
  PartOffer: 'partOffers',
  ServiceProviderProfile: 'providerProfiles',
  CustomerVerification: 'verifications',
  ServiceJob: 'serviceJobs',
  ServiceJobOffer: 'serviceOffers',
  ServiceContract: 'serviceContracts',
  Tender: 'tenders',
  TenderParticipant: 'tenderEntries',
  UsedListing: 'usedListings',
  UsedWantedAd: 'usedWantedAds',
  MarketDeal: 'dealAnswers',
  ServiceDeal: 'dealAnswers',
  WhatsAppConversation: 'whatsappChats',
  PartnerApplication: 'partnerApplications',
  ListingPriceHistory: 'priceHistory',
  BusinessMemberAction: 'teamActions',
  ...as('marketReviews', 'ServiceProviderReview', 'TenderReview', 'TenderCustomerReview', 'UsedSellerReview'),
  ...as('usedActivity', 'UsedContactReveal', 'UsedFavorite', 'UsedSeller', 'UsedWantedReply', 'UsedListingImageHash'),
  ...as('subscriptions', 'MarketTraderPlan', 'MarketSubscription', 'MarketFeaturedPlacement', 'ProviderSubscription'),
  ...as('payments', 'PlatformCharge', 'CommissionPayment', 'WalletWithdrawal', 'WalletAdjustmentRequest', 'FinancialDisposition', 'TenderPayment', 'DealConfirmReward'),
  ...as('referrals', 'ReferralCode', 'Referral', 'PilotWaitlistLead', 'GrowthQrCode'),
  ...as('reports', 'MarketReport', 'ServiceReport', 'UsedReport', 'MarketMaskAttempt'),
  ...as('accessCodes', 'LoginLink', 'EmailVerificationCode', 'PhoneOtp', 'ChatMarketDraft', 'ChatMarketPhoto', 'IntegrationLinkChallenge', 'ApprovalAssignment'),
  ...as('files', 'TenderFile', 'MarketFile'),
};

function as(key: string, ...models: string[]): Record<string, string> {
  return Object.fromEntries(models.map((m) => [m, key]));
}

// ── queries ─────────────────────────────────────────────────────────────────

const CHUNK = 1_000;
/** Table and column names come from the schema and refs.ts, never from a request. */
const name = (n: string) => Prisma.raw(`\`${n}\``);

export function* chunks<T>(values: Iterable<T>, size = CHUNK): Generator<T[]> {
  let part: T[] = [];
  for (const v of values) {
    part.push(v);
    if (part.length === size) {
      yield part;
      part = [];
    }
  }
  if (part.length) yield part;
}

/** Runs a query that selects one column AS v. */
export async function column(tx: PurgeTx, sql: Prisma.Sql): Promise<string[]> {
  const rows = await tx.$queryRaw<Array<{ v: unknown }>>(sql);
  return rows.filter((r) => r.v !== null && r.v !== undefined).map((r) => String(r.v));
}

/** `select` of the rows of `model` whose `col` is one of `values`. */
async function pick(tx: PurgeTx, model: string, select: string, col: string, values: Iterable<string>): Promise<string[]> {
  const { table } = modelInfo(model);
  const out: string[] = [];
  for (const part of chunks(values)) {
    out.push(...(await column(tx, Prisma.sql`SELECT DISTINCT ${name(select)} AS v FROM ${name(table)} WHERE ${name(col)} IN (${Prisma.join(part)})`)));
  }
  return out;
}

const keysWhere = (tx: PurgeTx, model: string, col: string, values: Iterable<string>) => pick(tx, model, modelInfo(model).pk, col, values);

function add(map: Ids, model: string, ids: Iterable<string>): string[] {
  const set = map.get(model) ?? new Set<string>();
  const fresh: string[] = [];
  for (const id of ids) {
    if (set.has(id)) continue;
    set.add(id);
    fresh.push(id);
  }
  if (set.size) map.set(model, set);
  return fresh;
}

const idsOf = (map: Ids, model: string): string[] => [...(map.get(model) ?? [])];

// ── collecting ──────────────────────────────────────────────────────────────

export async function collectFootprint(tx: PurgeTx, start: FootprintStart): Promise<Footprint> {
  const gone: Ids = new Map();
  const rows: Ids = new Map();
  const queue: Array<{ model: string; ids: string[]; live: boolean }> = [];
  for (const [live, from] of [[true, start.live], [false, start.missing]] as const) {
    for (const [model, ids] of Object.entries(from ?? {})) {
      const fresh = add(gone, model, ids);
      if (fresh.length) queue.push({ model, ids: fresh, live });
    }
  }
  const phones = await freePhones(tx, start.phones ?? [], gone);
  if (phones.length) queue.push({ model: PHONE, ids: add(gone, PHONE, phones), live: false });

  while (queue.length) {
    const { model, ids, live } = queue.shift()!;
    const edges = [
      ...(live ? modelInfo(model).cascades.filter((e) => !NOT_FOLLOWED.has(e.model)) : []),
      ...DELETE_REFS.filter((r) => r.to === model),
    ];
    for (const e of edges) {
      const found = add(rows, e.model, await keysWhere(tx, e.model, e.column, ids));
      add(gone, e.model, found);
      if (!found.length) continue;
      queue.push({ model: e.model, ids: found, live: true });
      if (e.model === 'WhatsAppConversation') {
        queue.push({ model: CHAT, ids: add(gone, CHAT, await pick(tx, e.model, 'chatId', 'id', found)), live: false });
      }
    }
  }

  const released: Footprint['released'] = [];
  for (const r of RELEASE_REFS) {
    const targets = gone.get(r.to);
    if (!targets?.size) continue;
    const ids = (await keysWhere(tx, r.model, r.column, targets)).filter((id) => !rows.get(r.model)?.has(id));
    if (ids.length) released.push({ model: r.model, column: r.column, ids });
  }

  const [assets, files] = await collectFiles(tx, start, gone, rows);
  return {
    gone,
    rows,
    released,
    events: await collectEvents(tx, gone),
    notices: await collectNotices(tx, gone),
    assets,
    files,
    recount: await collectRecount(tx, gone, rows),
  };
}

/** A phone in the forms our tables hold: +2010…, 2010… and, for Egypt, 010…. */
export function phoneForms(raw: string | null | undefined): string[] {
  const digits = (raw ?? '').replace(/\D/g, '').replace(/^00/, '');
  if (digits.length < 8) return [];
  const intl = /^01\d{9}$/.test(digits) ? `2${digits}` : digits;
  return [`+${intl}`, intl, ...(/^201\d{9}$/.test(intl) ? [intl.slice(1)] : [])];
}

/** The numbers no remaining account uses: a shared number keeps its chats and codes. */
async function freePhones(tx: PurgeTx, phones: Array<string | null | undefined>, gone: Ids): Promise<string[]> {
  const forms = [...new Set(phones.flatMap(phoneForms))];
  if (!forms.length) return [];
  const taken = new Set<string>();
  const note = (...values: Array<string | null>) => values.forEach((v) => phoneForms(v).forEach((f) => taken.add(f)));
  for (const part of chunks(forms)) {
    const users = await tx.user.findMany({
      where: { OR: [{ loginPhone: { in: part } }, { phone: { in: part } }, { whatsappPhone: { in: part } }] },
      select: { id: true, loginPhone: true, phone: true, whatsappPhone: true },
    });
    for (const u of users) if (!gone.get('User')?.has(u.id)) note(u.loginPhone, u.phone, u.whatsappPhone);
    const traders = await tx.traderProfile.findMany({
      where: { OR: [{ phone: { in: part } }, { whatsappPhone: { in: part } }] },
      select: { id: true, phone: true, whatsappPhone: true },
    });
    for (const t of traders) if (!gone.get('TraderProfile')?.has(t.id)) note(t.phone, t.whatsappPhone);
  }
  return forms.filter((f) => !taken.has(f));
}

/** Usage events by user, by what they are about, and by a device only these accounts used. */
async function collectEvents(tx: PurgeTx, gone: Ids): Promise<string[]> {
  const found = new Set<string>();
  const take = async (sql: Prisma.Sql) => (await column(tx, sql)).forEach((id) => found.add(id));
  const users = gone.get('User') ?? new Set<string>();

  for (const part of chunks(users)) {
    await take(Prisma.sql`SELECT id AS v FROM analytics_events WHERE userId IN (${Prisma.join(part)})`);
  }
  for (const ref of EVENT_REFS) {
    const path = `$.${ref.prop}`;
    const market = ref.market ? Prisma.sql`AND JSON_UNQUOTE(JSON_EXTRACT(props, '$.market')) = ${ref.market}` : Prisma.empty;
    for (const part of chunks(ref.models.flatMap((m) => idsOf(gone, m)))) {
      await take(Prisma.sql`SELECT id AS v FROM analytics_events WHERE name IN (${Prisma.join(ref.names)})
        AND JSON_UNQUOTE(JSON_EXTRACT(props, ${path})) IN (${Prisma.join(part)}) ${market}`);
    }
  }

  const devices = new Set<string>();
  for (const part of chunks(users)) {
    (await column(tx, Prisma.sql`SELECT DISTINCT anonymousId AS v FROM analytics_events WHERE userId IN (${Prisma.join(part)}) AND anonymousId IS NOT NULL`)).forEach((d) => devices.add(d));
  }
  for (const part of chunks(devices)) {
    const seen = await tx.$queryRaw<Array<{ device: string; userId: string }>>`
      SELECT DISTINCT anonymousId AS device, userId FROM analytics_events
      WHERE userId IS NOT NULL AND anonymousId IN (${Prisma.join(part)})`;
    const shared = new Set(seen.filter((s) => !users.has(s.userId)).map((s) => s.device));
    const own = part.filter((d) => !shared.has(d));
    if (own.length) await take(Prisma.sql`SELECT id AS v FROM analytics_events WHERE userId IS NULL AND anonymousId IN (${Prisma.join(own)})`);
  }
  return [...found];
}

async function collectNotices(tx: PurgeTx, gone: Ids): Promise<string[]> {
  const found = new Set<string>();
  for (const [key, model] of Object.entries(NOTICE_REFS)) {
    const path = `$.${key}`;
    for (const part of chunks(gone.get(model) ?? [])) {
      const ids = await column(tx, Prisma.sql`SELECT id AS v FROM notifications WHERE metadata IS NOT NULL
        AND JSON_UNQUOTE(JSON_EXTRACT(metadata, ${path})) IN (${Prisma.join(part)})`);
      ids.forEach((id) => found.add(id));
    }
  }
  return [...found];
}

/**
 * Identity papers, voice notes, request photos, and the files attached to
 * tenders and requests. Other photos stay (a supplier's may be in the
 * catalogue) and so do receipts, which back a payment.
 */
async function collectFiles(tx: PurgeTx, start: FootprintStart, gone: Ids, rows: Ids): Promise<[string[], StoredFile[]]> {
  const files: StoredFile[] = [];
  const assets: string[] = [];
  const photos: string[] = [];
  for (const userId of start.live?.User ?? []) photos.push(...(await collectUserMedia(tx, userId)));
  for (const part of chunks(gone.get('User') ?? [])) {
    const found = await tx.uploadedAsset.findMany({
      where: { uploaderId: { in: part }, deletedAt: null, OR: [{ kind: { in: ['VERIFICATION_DOC', 'AUDIO'] } }, { filename: { in: photos } }] },
      select: { id: true, kind: true, filename: true },
    });
    for (const a of found) {
      const where = storageLocation(a.kind, a.filename);
      if (!where) continue;
      assets.push(a.id);
      files.push(where);
    }
  }
  for (const [model, folder] of [['TenderFile', 'tenders'], ['MarketFile', 'market-files']]) {
    const names = await pick(tx, model, 'filename', modelInfo(model).pk, rows.get(model) ?? []);
    files.push(...names.map((filename): StoredFile => ({ key: `${folder}/${filename}`, visibility: 'private' })));
  }
  return [assets, files];
}

async function collectRecount(tx: PurgeTx, gone: Ids, rows: Ids): Promise<Recount> {
  const users = gone.get('User') ?? [];
  const left = (model: string, ids: string[]) => [...new Set(ids)].filter((id) => !gone.get(model)?.has(id));
  return {
    traders: left('TraderProfile', await pick(tx, 'Review', 'traderId', 'userId', users)),
    providers: left('ServiceProviderProfile', await pick(tx, 'ServiceProviderReview', 'providerId', 'userId', users)),
    sellers: left('User', await pick(tx, 'UsedSellerReview', 'sellerUserId', 'buyerUserId', users)),
    requests: left('PartRequest', await pick(tx, 'PartOffer', 'requestId', 'id', rows.get('PartOffer') ?? [])),
    jobs: left('ServiceJob', await pick(tx, 'ServiceJobOffer', 'jobId', 'id', rows.get('ServiceJobOffer') ?? [])),
    listings: left('UsedListing', [
      ...(await pick(tx, 'UsedContactReveal', 'listingId', 'id', rows.get('UsedContactReveal') ?? [])),
      ...(await pick(tx, 'UsedFavorite', 'listingId', 'id', rows.get('UsedFavorite') ?? [])),
    ]),
  };
}

// ── reporting ───────────────────────────────────────────────────────────────

export function footprintCounts(f: Footprint): PurgeCounts {
  const counts: PurgeCounts = {};
  const plus = (key: string, n: number) => {
    counts[key] = (counts[key] ?? 0) + n;
  };
  for (const [model, ids] of f.rows) if (COUNT_AS[model]) plus(COUNT_AS[model], ids.size);
  plus('analyticsEvents', f.events.length);
  plus('staleNotifications', f.notices.length);
  plus('files', f.assets.length);
  plus('recordsDetached', new Set(f.released.flatMap((r) => r.ids.map((id) => `${r.model}:${id}`))).size);
  return pruneCounts(counts);
}

/** Every row that goes, for the archive kept on the audit row. */
export async function snapshotFootprint(tx: PurgeTx, f: Footprint): Promise<Record<string, unknown>> {
  const out: Record<string, unknown> = {};
  for (const [model, ids] of f.rows) {
    if (!NOT_ARCHIVED.has(model)) out[model] = await rowsOf(tx, model, ids);
  }
  if (f.notices.length) out.Notification = await rowsOf(tx, 'Notification', f.notices);
  if (f.events.length) {
    out.AnalyticsEvent = f.events.length <= EVENTS_ARCHIVED ? await rowsOf(tx, 'AnalyticsEvent', f.events) : await eventSummary(tx, f.events);
  }
  if (f.released.length) out.released = f.released;
  return out;
}

async function rowsOf(tx: PurgeTx, model: string, ids: Iterable<string>): Promise<unknown[]> {
  const { table, pk } = modelInfo(model);
  const out: unknown[] = [];
  for (const part of chunks(ids)) {
    out.push(...(await tx.$queryRaw<unknown[]>(Prisma.sql`SELECT * FROM ${name(table)} WHERE ${name(pk)} IN (${Prisma.join(part)})`)));
  }
  return out.map(plain);
}

async function eventSummary(tx: PurgeTx, ids: string[]) {
  const days = new Map<string, number>();
  for (const part of chunks(ids)) {
    const rows = await tx.$queryRaw<Array<{ day: string; name: string; n: bigint }>>`
      SELECT DATE_FORMAT(occurredAt, '%Y-%m-%d') AS day, name, COUNT(*) AS n FROM analytics_events
      WHERE id IN (${Prisma.join(part)}) GROUP BY day, name`;
    for (const r of rows) days.set(`${r.day} ${r.name}`, (days.get(`${r.day} ${r.name}`) ?? 0) + Number(r.n));
  }
  return { summarized: true, total: ids.length, byDayAndName: Object.fromEntries(days) };
}

/** BigInt ids have no JSON form. */
function plain(row: unknown): unknown {
  return Object.fromEntries(Object.entries(row as object).map(([k, v]) => [k, typeof v === 'bigint' ? v.toString() : v]));
}

// ── deleting ────────────────────────────────────────────────────────────────

/** Runs BEFORE the account rows go: a commission payment, for one, holds its invoice back. */
export async function purgeFootprint(tx: PurgeTx, f: Footprint): Promise<PurgeCounts> {
  for (const model of Object.keys(DELETE_WITH)) await deleteRows(tx, model, f.rows.get(model) ?? []);
  for (const { model, column: col, ids } of f.released) {
    const { table, pk } = modelInfo(model);
    for (const part of chunks(ids)) {
      await tx.$executeRaw(Prisma.sql`UPDATE ${name(table)} SET ${name(col)} = NULL WHERE ${name(pk)} IN (${Prisma.join(part)})`);
    }
  }
  await deleteRows(tx, 'AnalyticsEvent', f.events);
  await deleteRows(tx, 'Notification', f.notices);
  await deleteRows(tx, 'UploadedAsset', f.assets);
  return footprintCounts(f);
}

async function deleteRows(tx: PurgeTx, model: string, ids: Iterable<string>): Promise<void> {
  const { table, pk } = modelInfo(model);
  for (const part of chunks(ids)) {
    await tx.$executeRaw(Prisma.sql`DELETE FROM ${name(table)} WHERE ${name(pk)} IN (${Prisma.join(part)})`);
  }
}

/** Runs AFTER everything is gone: averages and counters of the accounts that stay, from the rows that are left. */
export async function applyRecount(tx: PurgeTx, r: Recount): Promise<void> {
  const reviewed = { rating: true, createdAt: true, isPublic: true, excludedReason: true } as const;
  for (const id of r.traders) {
    const agg = aggregateRatings(await tx.review.findMany({ where: { traderId: id }, select: { userId: true, ...reviewed } }));
    await tx.traderProfile.updateMany({ where: { id }, data: { rating: agg.average, ratingCount: agg.count } });
  }
  for (const id of r.providers) {
    const agg = aggregateRatings(await tx.serviceProviderReview.findMany({ where: { providerId: id }, select: { userId: true, ...reviewed } }));
    await tx.serviceProviderProfile.updateMany({ where: { id }, data: { rating: agg.average, ratingCount: agg.count } });
  }
  for (const userId of r.sellers) {
    const reviews = await tx.usedSellerReview.findMany({ where: { sellerUserId: userId }, select: { buyerUserId: true, ...reviewed } });
    const agg = aggregateRatings(reviews.map(({ buyerUserId, ...v }) => ({ userId: buyerUserId, ...v })));
    await tx.usedSeller.updateMany({ where: { userId }, data: { rating: agg.average, ratingCount: agg.count } });
  }
  // offersCount tracks active offers; "announced" never exceeds it, so the next offer is announced again.
  for (const id of r.requests) {
    const active = await tx.partOffer.count({ where: { requestId: id, status: 'ACTIVE' } });
    await tx.partRequest.updateMany({ where: { id }, data: { offersCount: active } });
    await tx.partRequest.updateMany({ where: { id, offersNotified: { gt: active } }, data: { offersNotified: active } });
  }
  for (const id of r.jobs) {
    const active = await tx.serviceJobOffer.count({ where: { jobId: id, status: 'ACTIVE' } });
    await tx.serviceJob.updateMany({ where: { id }, data: { offersCount: active } });
    await tx.serviceJob.updateMany({ where: { id, offersNotified: { gt: active } }, data: { offersNotified: active } });
  }
  for (const id of r.listings) {
    await tx.usedListing.updateMany({
      where: { id },
      data: {
        revealsCount: await tx.usedContactReveal.count({ where: { listingId: id } }),
        favoritesCount: await tx.usedFavorite.count({ where: { listingId: id } }),
      },
    });
  }
}

export const recountSize = (r: Recount): number => Object.values(r).reduce((n, ids) => n + ids.length, 0);
