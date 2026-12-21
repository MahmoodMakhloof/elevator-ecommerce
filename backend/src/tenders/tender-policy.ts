/**
 * Tender rules as pure functions (no DB): lifecycle, fees, refunds on
 * cancel/expiry, who may bid, and the sealed-bid serializers. Everything that
 * decides about money or about what a viewer may see lives here, with specs.
 */

/**
 * «Services wanted»: the admin-managed service category slugs
 * (`providers/service-categories.ts`, e.g. `installation`, `motor-rewinding`,
 * `scaffolding`) plus two tender-only values kept in upper case: SUPPLY (parts
 * supply: approved traders may bid) and OTHER. Rows written before the switch
 * hold INSTALLATION/MAINTENANCE/REPAIR/MODERNIZATION: mapped to the slugs on read.
 */
export const TENDER_ONLY_SERVICES = ['SUPPLY', 'OTHER'] as const;
export const LEGACY_TENDER_SERVICES: Record<string, string> = {
  INSTALLATION: 'installation',
  MAINTENANCE: 'maintenance',
  REPAIR: 'repair',
  MODERNIZATION: 'modernization',
};
/** The legacy fixed list (still accepted on input; mapped to slugs). */
export const TENDER_SERVICES = ['INSTALLATION', 'MAINTENANCE', 'SUPPLY', 'MODERNIZATION', 'REPAIR', 'OTHER'] as const;
/** A category slug or SUPPLY / OTHER. */
export type TenderService = string;
/** Input shape check (the DB check for slugs is filterServiceCategorySlugs). */
export const TENDER_SERVICE_PATTERN = /^(?:[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*)$/;
export const TENDER_SERVICES_MAX = 20;

export type TenderStatus =
  | 'DRAFT'
  | 'PENDING_PAYMENT'
  | 'OPEN'
  | 'CLOSED'
  | 'AWARDED'
  | 'CANCELLED'
  | 'EXPIRED_NO_BIDS';

export type TenderAction = 'REQUEST_PAYMENT' | 'PUBLISH' | 'CLOSE' | 'EXPIRE' | 'AWARD' | 'CANCEL';

/**
 * DRAFT → PENDING_PAYMENT (bank transfer chosen) → OPEN (fee confirmed, or free)
 * OPEN → CLOSED (deadline or early close, with bids) | EXPIRED_NO_BIDS (deadline, no bids)
 * CLOSED → AWARDED. CANCEL from anything not final and not AWARDED.
 */
const TRANSITIONS: Record<TenderStatus, Partial<Record<TenderAction, TenderStatus>>> = {
  DRAFT: { REQUEST_PAYMENT: 'PENDING_PAYMENT', PUBLISH: 'OPEN', CANCEL: 'CANCELLED' },
  PENDING_PAYMENT: { REQUEST_PAYMENT: 'PENDING_PAYMENT', PUBLISH: 'OPEN', CANCEL: 'CANCELLED' },
  OPEN: { CLOSE: 'CLOSED', EXPIRE: 'EXPIRED_NO_BIDS', CANCEL: 'CANCELLED' },
  CLOSED: { AWARD: 'AWARDED', CANCEL: 'CANCELLED' },
  AWARDED: {},
  CANCELLED: {},
  EXPIRED_NO_BIDS: {},
};

export function nextStatus(from: TenderStatus, action: TenderAction): TenderStatus | null {
  return TRANSITIONS[from]?.[action] ?? null;
}

export function canTransition(from: TenderStatus, action: TenderAction): boolean {
  return nextStatus(from, action) !== null;
}

/** Bid amounts are visible (to the owner, and to admins) only once the tender is closed. */
export function bidsRevealed(status: TenderStatus): boolean {
  return status === 'CLOSED' || status === 'AWARDED';
}

/** Bids can be placed, edited or withdrawn. */
export function biddingOpen(t: { status: TenderStatus; deadline: Date; hiddenAt?: Date | null }, now: Date): boolean {
  return t.status === 'OPEN' && !t.hiddenAt && t.deadline.getTime() > now.getTime();
}

// ── settings ────────────────────────────────────────────────────────────────

export const TENDER_SETTING_KEYS = {
  ENABLED: 'tenders.enabled',
  CREATION_FEE: 'tenders.creationFee',
  ENTRY_FEE: 'tenders.entryFee',
  FEES_BY_COUNTRY: 'tenders.feesByCountry',
  MIN_HOURS: 'tenders.minDurationHours',
  MAX_DAYS: 'tenders.maxDurationDays',
  FOLLOW_UP_DAYS: 'tenders.followUpDays',
} as const;

export interface TenderFees {
  creation: number;
  entry: number;
}

export interface TenderSettings {
  enabled: boolean;
  /** Egypt (EGP): the plain number settings. */
  defaultFees: TenderFees;
  /** Other countries, in their own currency: { "SA": { creation, entry } }. */
  byCountry: Record<string, TenderFees>;
  minDurationHours: number;
  maxDurationDays: number;
  /** «المشروع ماشي؟» this many days after the award (0 = off). */
  followUpDays: number;
}

const num = (v: unknown, def: number, min = 0, max = Number.MAX_SAFE_INTEGER) => {
  const n = typeof v === 'number' ? v : Number(String(v ?? '').trim());
  if (String(v ?? '').trim() === '' || !Number.isFinite(n)) return def;
  return Math.min(max, Math.max(min, n));
};

/**
 * `{"SA":{"creation":200,"entry":100}}` → map. Invalid JSON or entries are
 * reported by `validateFeesByCountry` on save and ignored here.
 */
export function parseFeesByCountry(raw: string | null | undefined): Record<string, TenderFees> {
  const out: Record<string, TenderFees> = {};
  if (!raw || !raw.trim()) return out;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return out;
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return out;
  for (const [code, v] of Object.entries(parsed as Record<string, unknown>)) {
    if (!/^[A-Za-z]{2}$/.test(code) || !v || typeof v !== 'object') continue;
    const o = v as Record<string, unknown>;
    const creation = Number(o.creation);
    const entry = Number(o.entry);
    if (!Number.isFinite(creation) || creation < 0 || !Number.isFinite(entry) || entry < 0) continue;
    out[code.toUpperCase()] = { creation, entry };
  }
  return out;
}

/** Save-time check for the admin textarea; null = acceptable. Arabic message. */
export function validateFeesByCountry(raw: string): string | null {
  const v = raw.trim();
  if (!v) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(v);
  } catch {
    return 'رسوم المناقصات حسب الدولة: صيغة JSON غير صحيحة';
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return 'رسوم المناقصات حسب الدولة: يجب أن تكون كائن JSON مثل {"SA":{"creation":200,"entry":100}}';
  }
  for (const [code, e] of Object.entries(parsed as Record<string, unknown>)) {
    if (!/^[A-Z]{2}$/.test(code)) return `رسوم المناقصات حسب الدولة: رمز الدولة «${code}» غير صحيح (حرفان كبيران)`;
    const o = (e ?? {}) as Record<string, unknown>;
    for (const k of ['creation', 'entry']) {
      const n = Number(o[k]);
      if (o[k] === undefined || !Number.isFinite(n) || n < 0) {
        return `رسوم المناقصات حسب الدولة: «${code}.${k}» يجب أن يكون رقمًا لا يقل عن 0`;
      }
    }
  }
  return null;
}

export function parseTenderSettings(values: Record<string, string | null | undefined>): TenderSettings {
  const enabledRaw = String(values[TENDER_SETTING_KEYS.ENABLED] ?? '1').trim().toLowerCase();
  return {
    enabled: !(enabledRaw === '0' || enabledRaw === 'false' || enabledRaw === 'off'),
    defaultFees: {
      creation: num(values[TENDER_SETTING_KEYS.CREATION_FEE], 0),
      entry: num(values[TENDER_SETTING_KEYS.ENTRY_FEE], 0),
    },
    byCountry: parseFeesByCountry(values[TENDER_SETTING_KEYS.FEES_BY_COUNTRY] ?? ''),
    minDurationHours: num(values[TENDER_SETTING_KEYS.MIN_HOURS], 24, 1, 24 * 30),
    maxDurationDays: num(values[TENDER_SETTING_KEYS.MAX_DAYS], 90, 1, 365),
    followUpDays: Math.floor(num(values[TENDER_SETTING_KEYS.FOLLOW_UP_DAYS], 30, 0, 365)),
  };
}

/** Default (number settings) country: Egypt, EGP. */
export const DEFAULT_FEE_COUNTRY = 'EG';

/**
 * Fees for a tender in `countryCode`, in that country's currency. Egypt uses the
 * plain settings unless the map overrides it; any other country must be in the
 * map (null → the tender cannot be created there until finance sets its fees:
 * charging EGP amounts in another currency would be wrong).
 */
export function feesFor(s: TenderSettings, countryCode: string): TenderFees | null {
  const code = countryCode.toUpperCase();
  if (s.byCountry[code]) return s.byCountry[code];
  if (code === DEFAULT_FEE_COUNTRY) return s.defaultFees;
  // Tenders are free (both fees 0): nothing to charge in any currency, so a
  // country missing from the map is free too instead of refused.
  if (!(s.defaultFees.creation > 0) && !(s.defaultFees.entry > 0)) return { creation: 0, entry: 0 };
  return null;
}

/** Round to the currency's minor units (KWD 3, EGP 2, IQD 0). */
export function roundMoney(amount: number, decimals: number): number {
  const f = 10 ** Math.max(0, Math.min(3, decimals));
  return Math.round(amount * f) / f;
}

export type DeadlineProblem = 'TOO_SOON' | 'TOO_FAR' | 'INVALID';

export function deadlineProblem(deadline: Date, now: Date, s: Pick<TenderSettings, 'minDurationHours' | 'maxDurationDays'>): DeadlineProblem | null {
  const t = deadline.getTime();
  if (!Number.isFinite(t)) return 'INVALID';
  if (t < now.getTime() + s.minDurationHours * 3_600_000) return 'TOO_SOON';
  if (t > now.getTime() + s.maxDurationDays * 86_400_000) return 'TOO_FAR';
  return null;
}

// ── refunds ────────────────────────────────────────────────────────────────

export interface RefundPlan {
  /** Give the customer's creation fee back. */
  refundCreation: boolean;
  /** Give the entry fee back to every joined bidder ... */
  refundEntries: 'ALL' | 'NONE' | 'WITHOUT_BID';
}

/**
 * Cancellation (owner rules):
 *  - nobody joined yet → creation fee back;
 *  - someone joined → creation fee kept, every entry fee back.
 * An admin cancelling (moderation) always refunds entry fees; the creation fee
 * follows the same rule unless the admin decides explicitly.
 */
export function cancelRefundPlan(input: { joinedCount: number; by: 'CUSTOMER' | 'ADMIN'; adminRefundCreation?: boolean }): RefundPlan {
  const nobodyJoined = input.joinedCount === 0;
  if (input.by === 'ADMIN') {
    return {
      refundCreation: input.adminRefundCreation ?? nobodyJoined,
      refundEntries: nobodyJoined ? 'NONE' : 'ALL',
    };
  }
  return nobodyJoined ? { refundCreation: true, refundEntries: 'NONE' } : { refundCreation: false, refundEntries: 'ALL' };
}

/**
 * At the deadline: with at least one submitted bid the tender closes (bids are
 * revealed); without any it expires and the creation fee goes back (the
 * customer got nothing for it). Entry fees of companies that joined but never
 * bid are kept: they had the full file.
 */
export function deadlineOutcome(submittedBids: number): { status: 'CLOSED' | 'EXPIRED_NO_BIDS'; plan: RefundPlan } {
  return submittedBids > 0
    ? { status: 'CLOSED', plan: { refundCreation: false, refundEntries: 'NONE' } }
    : { status: 'EXPIRED_NO_BIDS', plan: { refundCreation: true, refundEntries: 'NONE' } };
}

/**
 * The customer closes early (needs at least one bid). Companies that paid to
 * join but had not bid yet lose the remaining time, so their entry fee goes back.
 */
export function earlyClosePlan(): RefundPlan {
  return { refundCreation: false, refundEntries: 'WITHOUT_BID' };
}

/** Idempotency keys for wallet entries: one fee debit and at most one refund per payment, ever. */
export const walletKeys = {
  fee: (paymentId: string) => `tender-fee:${paymentId}`,
  refund: (paymentId: string) => `tender-refund:${paymentId}`,
};

// ── who may bid ─────────────────────────────────────────────────────────────

export interface BidderFacts {
  /** isVerifiedCompanyProvider (providers/provider-eligibility.ts). */
  verifiedCompany: boolean;
  trader: { isActive: boolean; marketMutedAt: Date | null; marketMutedUntil: Date | null; anonymizedAt?: Date | null; isCabinManufacturer?: boolean } | null;
}

/**
 * A cabin design's request for quotes («اطلب عروض أسعار من المصانع», owner 2026-12-21)
 * is a tender in the cabin-manufacturing category (cabin/cabin-commerce.ts
 * CABIN_TENDER_SERVICE_SLUG, kept equal). Only cabin factories bid on it — a factory is
 * a TraderProfile with isCabinManufacturer, so it bids as kind TRADER with its
 * traderId (cards, contact and rating reuse the trader paths) — and it is free:
 * no creation fee for the customer, no entry fee for the factories.
 */
export const CABIN_TENDER_SLUG = 'cabin-manufacturing';

export function isCabinTender(services: unknown): boolean {
  return normalizeServices(services).includes(CABIN_TENDER_SLUG);
}

/** Tender fees, with the cabin request for quotes always free. */
export function feesForTender(s: TenderSettings, countryCode: string, services: unknown): TenderFees | null {
  if (isCabinTender(services)) return { creation: 0, entry: 0 };
  return feesFor(s, countryCode);
}

export function traderMuted(t: { marketMutedAt: Date | null; marketMutedUntil: Date | null }, now: Date): boolean {
  if (!t.marketMutedAt) return false;
  return !t.marketMutedUntil || t.marketMutedUntil.getTime() > now.getTime();
}

export function traderApproved(t: BidderFacts['trader'], now: Date): boolean {
  return !!t && t.isActive && !t.anonymizedAt && !traderMuted(t, now);
}

/**
 * Verified companies may bid on any tender but a cabin request for quotes; approved
 * parts traders only on tenders that want SUPPLY; cabin factories only on cabin
 * requests (as TRADER). Technicians never (they are not companies).
 */
export function bidderKind(f: BidderFacts, tender: { hasSupply: boolean; cabin?: boolean }, now: Date): 'COMPANY' | 'TRADER' | null {
  if (tender.cabin) return f.trader?.isCabinManufacturer && traderApproved(f.trader, now) ? 'TRADER' : null;
  if (f.verifiedCompany) return 'COMPANY';
  if (tender.hasSupply && traderApproved(f.trader, now)) return 'TRADER';
  return null;
}

/**
 * One value → its canonical form: SUPPLY / OTHER upper-case, a legacy fixed
 * value → its slug, anything else a lower-case slug; null when malformed.
 */
export function normalizeService(value: unknown): TenderService | null {
  const raw = String(value ?? '').trim();
  if (!raw || raw.length > 60 || !TENDER_SERVICE_PATTERN.test(raw)) return null;
  const up = raw.toUpperCase();
  if ((TENDER_ONLY_SERVICES as readonly string[]).includes(up)) return up;
  if (LEGACY_TENDER_SERVICES[up]) return LEGACY_TENDER_SERVICES[up];
  return raw.toLowerCase();
}

/** Canonical, unique, in order (read-time mapping of legacy rows included). Not a DB check. */
export function normalizeServices(input: unknown): TenderService[] {
  if (!Array.isArray(input)) return [];
  const out: TenderService[] = [];
  for (const s of input) {
    const v = normalizeService(s);
    if (v && !out.includes(v)) out.push(v);
  }
  return out;
}

/** Splits canonical services into tender-only values and category slugs (to check against the DB). */
export function splitServices(services: TenderService[]): { tenderOnly: string[]; slugs: string[] } {
  const tenderOnly = services.filter((s) => (TENDER_ONLY_SERVICES as readonly string[]).includes(s));
  return { tenderOnly, slugs: services.filter((s) => !tenderOnly.includes(s)) };
}

/** Stored values that mean this canonical service (a slug also matches its legacy upper-case row). */
export function storedServiceVariants(service: TenderService): string[] {
  const legacy = Object.entries(LEGACY_TENDER_SERVICES).find(([, slug]) => slug === service)?.[0];
  return legacy ? [service, legacy] : [service];
}

// ── sealed bids: what each viewer gets ──────────────────────────────────────

export interface BidRow {
  id: string;
  participantId: string;
  totalAmount: unknown;
  breakdown: unknown;
  lines: unknown;
  executionDays: number | null;
  warranty: string | null;
  paymentTerms: string | null;
  notes: string | null;
  status: 'SUBMITTED' | 'WITHDRAWN';
  submittedAt: Date;
  updatedAt: Date;
  withdrawnAt?: Date | null;
}

const toNum = (v: unknown): number => {
  const n = typeof v === 'number' ? v : Number((v as { toString?: () => string })?.toString?.() ?? v);
  return Number.isFinite(n) ? n : 0;
};

function cleanBreakdown(v: unknown): Array<{ service: string; amount: number; note?: string }> {
  if (!Array.isArray(v)) return [];
  return v
    .filter((r) => r && typeof r === 'object')
    .map((r: any) => ({ service: normalizeService(r.service) ?? String(r.service ?? ''), amount: toNum(r.amount), ...(r.note ? { note: String(r.note) } : {}) }));
}

function cleanLines(v: unknown): Array<{ tenderItemId: string; unitPrice: number }> {
  if (!Array.isArray(v)) return [];
  return v
    .filter((r) => r && typeof r === 'object')
    .map((r: any) => ({ tenderItemId: String(r.tenderItemId ?? ''), unitPrice: toNum(r.unitPrice) }));
}

/** Full bid content (amounts included). Only through the gated helpers below. */
function fullBid(b: BidRow) {
  return {
    id: b.id,
    status: b.status,
    totalAmount: toNum(b.totalAmount),
    breakdown: cleanBreakdown(b.breakdown),
    lines: cleanLines(b.lines),
    executionDays: b.executionDays,
    warranty: b.warranty,
    paymentTerms: b.paymentTerms,
    notes: b.notes,
    submittedAt: b.submittedAt,
    updatedAt: b.updatedAt,
  };
}

/** The bidder's own bid: always theirs to see. */
export function bidForBidder(b: BidRow, viewerParticipantId: string) {
  if (b.participantId !== viewerParticipantId) throw new Error('SEALED_BID: not the bidder');
  return fullBid(b);
}

/**
 * Bids for the tender owner (or an admin). Before close: only counts — no
 * amounts, no terms, no notes, nothing that could hint at a price. After
 * close: submitted bids only (withdrawn ones are not offers), cheapest first.
 */
export function bidsForOwner(status: TenderStatus, bids: BidRow[]):
  | { revealed: false; bidsCount: number }
  | { revealed: true; bidsCount: number; bids: Array<ReturnType<typeof fullBid> & { participantId: string }> } {
  const submitted = bids.filter((b) => b.status === 'SUBMITTED');
  if (!bidsRevealed(status)) return { revealed: false, bidsCount: submitted.length };
  return {
    revealed: true,
    bidsCount: submitted.length,
    bids: submitted
      .map((b) => ({ ...fullBid(b), participantId: b.participantId }))
      .sort((a, b) => a.totalAmount - b.totalAmount),
  };
}

/**
 * Sealed envelopes for the tender owner (or an admin) while bidding is open:
 * WHO has submitted and WHEN, one entry per submitted bid, earliest first.
 * Only the participant and the submission time leave here: no amount, no
 * lines, no terms, no notes, no files. Empty in any other state (after close
 * the full bids replace the envelopes).
 */
export function sealedEnvelopesForOwner(status: TenderStatus, bids: BidRow[]): Array<{ participantId: string; submittedAt: Date }> {
  if (status !== 'OPEN' || bidsRevealed(status)) return [];
  return bids
    .filter((b) => b.status === 'SUBMITTED')
    .map((b) => ({ participantId: b.participantId, submittedAt: b.submittedAt }))
    .sort((a, b) => new Date(a.submittedAt).getTime() - new Date(b.submittedAt).getTime());
}

/** Teaser for a company that has not joined (or cannot): no file, no lines, no contact. */
export function tenderTeaser(t: {
  id: string;
  reference: string;
  title: string;
  services: unknown;
  countryCode: string;
  regionId: string | null;
  deadline: Date;
  createdAt: Date;
  publishedAt: Date | null;
  status: TenderStatus;
  entryFee: unknown;
  currency: string;
  currencyDecimals: number;
  _count?: { items?: number; files?: number };
  buildingType?: string | null;
  floors?: number | null;
  elevatorsCount?: number | null;
  valueBand?: string | null;
}) {
  return {
    id: t.id,
    reference: t.reference,
    title: t.title,
    services: normalizeServices(t.services),
    countryCode: t.countryCode,
    regionId: t.regionId,
    deadline: t.deadline,
    createdAt: t.publishedAt ?? t.createdAt,
    status: t.status,
    linesCount: t._count?.items ?? 0,
    filesCount: t._count?.files ?? 0,
    entryFee: toNum(t.entryFee),
    currency: t.currency,
    currencyDecimals: t.currencyDecimals,
    /** Owner-provided scale (each null when not given). */
    scale: scaleView(t),
  };
}

// ── file types ────────────────────────────────────────────────────────────

export const TENDER_FILE_MAX_BYTES = 15 * 1024 * 1024;
export const TENDER_FILES_MAX = 15;
/** Uploaded tender/bid files per user per day, in bytes. */
export const TENDER_UPLOAD_DAILY_BYTES = 300 * 1024 * 1024;

const EXT_MIME: Record<string, string> = {
  pdf: 'application/pdf',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xls: 'application/vnd.ms-excel',
  csv: 'text/csv',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  doc: 'application/msword',
  dwg: 'image/vnd.dwg',
  dxf: 'image/vnd.dxf',
  zip: 'application/zip',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
};

export function mimeForExt(ext: string): string | null {
  return EXT_MIME[ext.toLowerCase()] ?? null;
}

/**
 * The extension we store a file under, checked against its first bytes so a
 * renamed executable or HTML page is refused. Office/zip formats share the
 * zip signature; old Office shares the OLE signature; CSV/DXF are text.
 */
export function detectTenderFile(originalName: string, head: Buffer): { ext: string; mime: string } | null {
  const m = /\.([A-Za-z0-9]{2,5})$/.exec(originalName || '');
  const ext = m ? m[1].toLowerCase() : '';
  const mime = mimeForExt(ext);
  if (!mime || head.length < 4) return null;
  const b = head;
  const isZip = b[0] === 0x50 && b[1] === 0x4b && (b[2] === 0x03 || b[2] === 0x05) ;
  const isOle = b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0;
  const ascii = b.toString('latin1', 0, Math.min(b.length, 512));
  const isText = !/[\x00-\x08\x0e-\x1f]/.test(ascii) && !/<\s*(script|html|svg|!doctype)/i.test(ascii);
  switch (ext) {
    case 'pdf':
      return ascii.startsWith('%PDF') ? { ext, mime } : null;
    case 'xlsx':
    case 'docx':
    case 'zip':
      return isZip ? { ext, mime } : null;
    case 'xls':
    case 'doc':
      return isOle ? { ext, mime } : null;
    case 'dwg':
      return ascii.startsWith('AC10') ? { ext, mime } : null;
    case 'csv':
    case 'dxf':
      return isText ? { ext, mime } : null;
    case 'jpg':
    case 'jpeg':
      return b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? { ext: 'jpg', mime } : null;
    case 'png':
      return b[0] === 0x89 && ascii.slice(1, 4) === 'PNG' ? { ext, mime } : null;
    case 'gif':
      return ascii.startsWith('GIF8') ? { ext, mime } : null;
    case 'webp':
      return ascii.startsWith('RIFF') && ascii.slice(8, 12) === 'WEBP' ? { ext, mime } : null;
    default:
      return null;
  }
}

/** `/api/v1/tender-files/<filename>` (or a full URL ending so) → filename. */
export const TENDER_FILE_NAME = /^[0-9]{10,14}-[a-f0-9]{16}\.[a-z0-9]{2,5}$/;
export function tenderFilenameFromUrl(url: unknown): string | null {
  if (typeof url !== 'string') return null;
  const path = url.split(/[?#]/)[0];
  const m = /\/tender-files\/([^/]+)$/.exec(path);
  if (!m) return null;
  return TENDER_FILE_NAME.test(m[1]) ? m[1] : null;
}

/** Who may download a tender file. */
export function mayReadTenderFile(input: {
  viewerId: string;
  isAdmin: boolean;
  file: { uploaderId: string; tenderId: string | null; bidId: string | null };
  tender: { customerId: string; status: TenderStatus } | null;
  /** Viewer is a JOINED participant of the file's tender. */
  viewerJoined: boolean;
  /** For a bid file: the bid's owner (participant user id). */
  bidOwnerId: string | null;
}): boolean {
  const { file, tender } = input;
  if (file.bidId) {
    if (input.bidOwnerId === input.viewerId) return true;
    if (!tender || !bidsRevealed(tender.status)) return false;
    return tender.customerId === input.viewerId || input.isAdmin;
  }
  if (file.tenderId) {
    if (!tender) return false;
    return tender.customerId === input.viewerId || input.isAdmin || input.viewerJoined;
  }
  // Not attached yet: only the uploader.
  return file.uploaderId === input.viewerId;
}

// ── richer teaser: scale fields (owner-provided, optional) ──────────────────

export const TENDER_BUILDING_TYPES = ['RESIDENTIAL', 'COMMERCIAL', 'ADMINISTRATIVE', 'HOSPITAL', 'HOTEL', 'MALL', 'INDUSTRIAL', 'GOVERNMENT', 'OTHER'] as const;
export type TenderBuildingType = (typeof TENDER_BUILDING_TYPES)[number];

/** Project value bands, in the tender's own currency (labels are rendered by the apps). */
export const TENDER_VALUE_BANDS = ['UNDER_100K', '100K_500K', '500K_2M', '2M_10M', 'OVER_10M'] as const;
export type TenderValueBand = (typeof TENDER_VALUE_BANDS)[number];

export const TENDER_SCALE_LIMITS = { floorsMax: 200, elevatorsMax: 500 } as const;

export interface TenderScale {
  buildingType: TenderBuildingType | null;
  floors: number | null;
  elevatorsCount: number | null;
  valueBand: TenderValueBand | null;
}

/** First invalid scale field, or null. Every field is optional (null/undefined = not given). */
export function scaleProblem(s: Partial<Record<keyof TenderScale, unknown>>): keyof TenderScale | null {
  if (s.buildingType != null && !(TENDER_BUILDING_TYPES as readonly string[]).includes(String(s.buildingType))) return 'buildingType';
  const int = (v: unknown, max: number) => Number.isInteger(v) && (v as number) >= 1 && (v as number) <= max;
  if (s.floors != null && !int(s.floors, TENDER_SCALE_LIMITS.floorsMax)) return 'floors';
  if (s.elevatorsCount != null && !int(s.elevatorsCount, TENDER_SCALE_LIMITS.elevatorsMax)) return 'elevatorsCount';
  if (s.valueBand != null && !(TENDER_VALUE_BANDS as readonly string[]).includes(String(s.valueBand))) return 'valueBand';
  return null;
}

export function scaleView(t: { buildingType?: string | null; floors?: number | null; elevatorsCount?: number | null; valueBand?: string | null }): TenderScale {
  return {
    buildingType: (TENDER_BUILDING_TYPES as readonly string[]).includes(String(t.buildingType)) ? (t.buildingType as TenderBuildingType) : null,
    floors: t.floors ?? null,
    elevatorsCount: t.elevatorsCount ?? null,
    valueBand: (TENDER_VALUE_BANDS as readonly string[]).includes(String(t.valueBand)) ? (t.valueBand as TenderValueBand) : null,
  };
}

// ── customer seriousness (shown to companies) ──────────────────────────────

/** A CLOSED tender still not awarded this long after closing counts as "not awarded". */
export const STALE_CLOSED_DAYS = 30;

export interface CustomerTenderRow {
  status: TenderStatus;
  publishedAt: Date | null;
  closedAt: Date | null;
  cancelledBy: string | null;
}

/**
 * The customer's tender history as companies see it before paying entry:
 * published, awarded, cancelled by the customer after publishing, and the award
 * rate («نسبة الترسية») = awarded ÷ decided, where decided = awarded + cancelled
 * by the customer after publishing + closed with bids but not awarded for
 * STALE_CLOSED_DAYS. Expired without bids is nobody's fault: not counted.
 */
export function customerTenderRecord(rows: CustomerTenderRow[], now: Date) {
  let published = 0;
  let awarded = 0;
  let cancelled = 0;
  let staleClosed = 0;
  for (const r of rows) {
    if (!r.publishedAt) continue;
    published++;
    if (r.status === 'AWARDED') awarded++;
    else if (r.status === 'CANCELLED' && r.cancelledBy === 'CUSTOMER') cancelled++;
    else if (r.status === 'CLOSED' && r.closedAt && now.getTime() - r.closedAt.getTime() > STALE_CLOSED_DAYS * 86_400_000) staleClosed++;
  }
  const decided = awarded + cancelled + staleClosed;
  return { published, awarded, cancelled, notAwarded: staleClosed, awardRate: decided ? Math.round((awarded / decided) * 100) : null };
}

// ── after the award: follow-up and the company's rating of the customer ────

export const TENDER_PROGRESS = ['ON_TRACK', 'DELAYED', 'STOPPED'] as const;
export type TenderProgress = (typeof TENDER_PROGRESS)[number];

/** «المشروع ماشي؟» is asked once, `days` after the award (setting tenders.followUpDays; 0 = off). */
export function followUpDue(t: { status: TenderStatus; awardedAt: Date | null; followUpAt: Date | null }, days: number, now: Date): boolean {
  if (days <= 0 || t.status !== 'AWARDED' || !t.awardedAt || t.followUpAt) return false;
  return now.getTime() - t.awardedAt.getTime() >= days * 86_400_000;
}

/** Customer reliability: average of the ratings winning companies gave the customer. */
export function customerReliability(ratings: number[]) {
  const valid = ratings.filter((r) => Number.isInteger(r) && r >= 1 && r <= 5);
  return { count: valid.length, average: valid.length ? Math.round((valid.reduce((a, b) => a + b, 0) / valid.length) * 10) / 10 : null };
}
