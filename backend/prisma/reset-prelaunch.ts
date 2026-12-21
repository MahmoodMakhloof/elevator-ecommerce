/**
 * reset-prelaunch.ts
 * ------------------
 * One-shot go-live data reset. Wipes every row of test / transactional data and
 * keeps what the platform needs to run (catalog, config, geography, CMS, admin
 * accounts, integration clients, ...). See docs/MONTRA_GO_LIVE_RUNBOOK.md.
 *
 * Runs inside the backend container, compiled like the other prisma scripts:
 *
 *   node dist/prisma/reset-prelaunch.js                      # DRY RUN (default)
 *   RESET_CONFIRM=<db name> node dist/prisma/reset-prelaunch.js --execute
 *
 * Safety:
 *   - dry-run is the default: prints per-model counts it WOULD delete / keep.
 *   - deletion needs BOTH --execute AND env RESET_CONFIRM equal to the database
 *     name taken from DATABASE_URL (printed first, with the host).
 *   - every Prisma model must be listed in exactly one of KEEP / WIPE / SCOPED
 *     (test/reset-prelaunch.spec.ts fails the build when a new model is missing).
 *   - refuses when a KEEP row would lose data (cascade / restrict) from the wipe.
 *   - one transaction; KEEP row counts are re-checked inside it and the whole
 *     thing rolls back if a single KEEP row changed.
 *   - it does NOT touch files on disk (see the runbook for upload folders).
 *
 * Kept users: every ADMIN, the emails listed in RESET_KEEP_EMAILS (comma
 * separated; use it for the internal "Montra" supplier user), and the user of a
 * trader profile whose companySlug is exactly "montra" / "montra-internal".
 */

// ---------------------------------------------------------------------------
// Classification
// ---------------------------------------------------------------------------

export type Disposition = 'KEEP' | 'WIPE' | 'SCOPED';

/** Build `{ Model: reason }` for several models sharing one reason. */
function group(reason: string, ...models: string[]): Record<string, string> {
  return Object.fromEntries(models.map((m) => [m, reason]));
}

/** Untouched. */
export const KEEP_MODELS: Record<string, string> = {
  ...group('catalog', 'Item', 'Category', 'Brand'),
  ...group('BOM templates', 'BomPattern', 'BomPatternItem'),
  ...group('cabin standard catalog + studio config (admin-owned options/models)',
    'CabinOptionGroup', 'CabinOption', 'CabinModel', 'CabinModelOption'),
  ...group('settings registry + feature switches', 'SystemSetting', 'CompanySetting', 'WhatsAppConfig'),
  ...group('geography / shipping tables', 'Country', 'Region', 'Section', 'SectionCountry', 'SectionDistance', 'ServiceCoverage'),
  ...group('service categories', 'ServiceCategory'),
  ...group('CMS / home content / blog', 'Banner', 'CompletedProject', 'ShowcaseClient', 'BlogCategory', 'BlogPost'),
  ...group('used-market category taxonomy (reference data)', 'UsedCategory'),
  ...group('fault-code reference library', 'FaultCodeBrand', 'FaultCodeModel', 'FaultCode'),
  ...group('what the assistant learned (admin-reviewed facts, missed searches)', 'AssistantNote'),
  ...group('integration clients (ERP API keys / webhooks)', 'IntegrationClient'),
  ...group('JUDGEMENT: real Search Console data, not test activity', 'SearchConsoleRow', 'SearchConsoleSync'),
  ...group('JUDGEMENT: compliance - record of who purged what (User FK is SET NULL)', 'PurgeAudit'),
  ...group('JUDGEMENT: marketing assets, no user data; printed QR codes must keep working', 'GrowthQrCode', 'GrowthCampaignSpend'),
};

/**
 * Partially wiped: rows are deleted only when they belong to a user / trader
 * profile that is NOT kept (see scopeWhere). Counted in both columns.
 */
export const SCOPED_MODELS: Record<string, string> = {
  User: 'keep admins + RESET_KEEP_EMAILS + Montra internal supplier user; wipe everyone else',
  TraderProfile: 'keep profiles of kept users (Montra internal supplier); wipe the rest',
  SupplierListing: 'keep the Montra internal supplier prices/offers; wipe other suppliers',
  TraderSection: 'per-trader pickup/coverage sections; follows the trader profile',
  TraderCategory: 'per-trader categories; follows the trader profile',
  TraderServedCountry: 'per-trader countries; follows the trader profile',
  CabinMaterial: 'per-factory materials; follows the trader profile',
  CabinFloorOption: 'per-factory floor options; follows the trader profile',
  CabinDoorStyle: 'per-factory door styles; follows the trader profile',
  CabinPricingProfile: 'per-factory pricing profile; follows the trader profile',
  CabinManufacturerOptionPrice: 'per-factory prices on the admin catalog; follows the trader profile',
  TotpRecoveryCode: 'admin 2FA recovery codes are kept; non-admin ones go',
  ExternalAccountLink: 'ERP links of kept users stay (admin); customer links go',
  UploadedAsset:
    'JUDGEMENT: receipt/verification rows and rows of wiped uploaders go; admin-uploaded images stay so the orphan sweep never reaps live catalog files',
};

/** Deleted completely (every row). */
export const WIPE_MODELS: Record<string, string> = {
  ...group('orders and everything hanging off them',
    'Order', 'OrderItem', 'SubOrder', 'SubOrderItem', 'SubOrderAssignment', 'DeliveryNote',
    'ReturnRequest', 'ReturnRequestItem', 'ReviewRequest', 'WhatsAppOrderNotice', 'PlatformCharge'),
  ...group('invoices, commissions, ledgers, dues, payouts',
    'Invoice', 'CommissionRecord', 'CommissionInvoice', 'CommissionPayment', 'TraderLedger',
    'CommissionLedgerEntry', 'WalletAdjustmentRequest', 'FinancialDisposition'),
  ...group('wallets, deposits, escrow, top-ups, withdrawals',
    'CustomerWallet', 'WalletTransaction', 'WalletTopup', 'WalletWithdrawal', 'DepositTransaction'),
  ...group('cabin designs and cabin orders', 'CabinDesign', 'CabinDesignSelection', 'CabinOrder', 'CabinOrderAssignment'),
  ...group('BOM projects (customer BOM work; templates are kept)', 'Project', 'ProjectSpecification', 'BillOfMaterialItem'),
  ...group('reviews, favourites, carts, addresses', 'Review', 'Favorite', 'CartShare', 'Address'),
  ...group('support tickets', 'SupportTicket', 'SupportTicketMessage'),
  ...group('notifications / push tokens', 'Notification', 'DeviceToken'),
  ...group('JUDGEMENT: audit logs of test activity; the pre-wipe dump is the archive (PurgeAudit is kept)',
    'ActivityLog', 'IntegrationAuditLog', 'BusinessMemberAction'),
  ...group('analytics / attribution / growth events',
    'AnalyticsEvent', 'UserAttribution', 'PartRequestAttribution', 'ReferralCode', 'Referral',
    'DealConfirmReward', 'PilotWaitlistLead', 'ApprovalAssignment'),
  ...group('chatbot conversations and memory', 'ChatConversation', 'ChatMessage', 'ChatMarketPhoto', 'ChatMarketDraft'),
  ...group('WhatsApp conversations / events', 'WhatsAppConversation', 'WhatsAppMessage', 'WhatsAppInboundEvent'),
  ...group('OTP / verification codes (sessions and refresh tokens are stateless JWT: nothing to wipe)',
    'PhoneOtp', 'LoginLink', 'EmailVerificationCode', 'CustomerVerification'),
  ...group('open market: requests, offers, threads, files, reports',
    'PartRequest', 'PartRequestCategory', 'PartRequestDispatch', 'PartOffer', 'PartOfferContactReveal',
    'TraderLinkUse', 'SupplierTask', 'MarketThread', 'MarketMessage', 'MarketInvoice', 'MarketMaskAttempt',
    'MarketFile', 'MarketReport', 'MarketDeal', 'MarketTraderPlan', 'MarketSubscription',
    'MarketFeaturedPlacement', 'IntegrationRfqOrigin'),
  ...group('used market: listings, wanted ads, sellers, reports',
    'UsedListing', 'UsedFavorite', 'UsedContactReveal', 'UsedSellerReview', 'UsedSeller',
    'UsedWantedAd', 'UsedWantedReply', 'UsedReport', 'UsedListingImageHash'),
  ...group('tenders / RFQs / bids',
    'Tender', 'TenderItem', 'TenderFile', 'TenderParticipant', 'TenderBid', 'TenderPayment',
    'TenderReview', 'TenderCustomerReview'),
  ...group('technicians and service providers (profiles, jobs, offers, reports, settlements)',
    'ServiceProviderProfile', 'ServiceProviderService', 'ServiceProviderRegion', 'ServiceProviderBrand',
    'ProviderWork', 'ProviderWorkPhoto', 'ProviderSubscription', 'ServiceProviderReview',
    'ServiceJob', 'ServiceJobAssignment', 'ServiceJobReport', 'ServiceJobSettlement', 'ServiceJobPayment',
    'ServiceJobDispatch', 'ServiceJobOffer', 'ServiceContactReveal', 'ServiceBooking', 'ServiceReport'),
  ...group('service requests, contracts, maintenance subscriptions',
    'ServiceRequest', 'ServiceQuote', 'ServiceContract', 'ServiceContractVisit', 'ServiceDeal',
    'MaintenanceSubscription', 'MaintenanceInvoice', 'MaintenanceVisit'),
  ...group('founding-trader grants (the programme is re-enabled from the dashboard on launch day)', 'FoundingSlot'),
  ...group('business team members', 'BusinessMember'),
  ...group('supplier-side logs, requests, price history, monthly reports',
    'ItemRequest', 'ListingPriceHistory', 'TraderMonthlyReport', 'PartnerApplication'),
  ...group('integration ephemera', 'IntegrationLinkChallenge', 'IntegrationOutbox'),
  ...group('JUDGEMENT: archive_* tables of removed features hold test data only',
    'ArchiveSupplierOffer', 'ArchiveSupplierOfferItem', 'ArchiveProjectQuote', 'ArchiveProjectOrder',
    'ArchiveProjectOrderItem', 'ArchivePricingRule', 'ArchiveOrderAssignment', 'ArchivePaymentTransaction',
    'ArchiveQuoteRequest', 'ArchiveQuoteRequestItem'),
};

/**
 * `@@ignore` models (the archive_* tables) have no Prisma Client API and no
 * foreign keys (migration 20261203400000 dropped them), so Prisma.dmmf does not
 * list them. They are classified in WIPE_MODELS above and emptied with SQL.
 * test/reset-prelaunch.spec.ts checks every @@ignore model is here with its
 * @@map table name.
 */
export const RAW_SQL_TABLES: Record<string, string> = {
  ArchiveSupplierOffer: 'archive_supplier_offers',
  ArchiveSupplierOfferItem: 'archive_supplier_offer_items',
  ArchiveProjectQuote: 'archive_project_quotes',
  ArchiveProjectOrder: 'archive_project_orders',
  ArchiveProjectOrderItem: 'archive_project_order_items',
  ArchivePricingRule: 'archive_pricing_rules',
  ArchiveOrderAssignment: 'archive_order_assignments',
  ArchivePaymentTransaction: 'archive_payment_transactions',
  ArchiveQuoteRequest: 'archive_quote_requests',
  ArchiveQuoteRequestItem: 'archive_quote_request_items',
};

export function dispositionOf(model: string): Disposition[] {
  const out: Disposition[] = [];
  if (model in KEEP_MODELS) out.push('KEEP');
  if (model in WIPE_MODELS) out.push('WIPE');
  if (model in SCOPED_MODELS) out.push('SCOPED');
  return out;
}

/** Models missing from every list, listed in more than one, or listed but not in the schema. */
export function checkClassification(schemaModels: string[]): {
  missing: string[];
  duplicated: string[];
  unknown: string[];
} {
  const all = new Set(schemaModels);
  const missing = schemaModels.filter((m) => dispositionOf(m).length === 0);
  const duplicated = schemaModels.filter((m) => dispositionOf(m).length > 1);
  const listed = new Set([
    ...Object.keys(KEEP_MODELS),
    ...Object.keys(WIPE_MODELS),
    ...Object.keys(SCOPED_MODELS),
  ]);
  const unknown = [...listed].filter((m) => !all.has(m));
  return { missing, duplicated, unknown };
}

// ---------------------------------------------------------------------------
// Schema graph (pure)
// ---------------------------------------------------------------------------

export type OnDelete = 'Cascade' | 'SetNull' | 'Restrict' | 'NoAction' | 'SetDefault';

export interface Fk {
  /** Relation field name on the owning model (e.g. "user"). */
  relField: string;
  /** Scalar FK columns (e.g. ["userId"]). */
  fields: string[];
  to: string;
  optional: boolean;
  onDelete: OnDelete;
}

export interface GraphModel {
  name: string;
  fks: Fk[];
}

/** Prisma's default referential action: Restrict for required relations, SetNull for optional. */
function defaultOnDelete(optional: boolean): OnDelete {
  return optional ? 'SetNull' : 'Restrict';
}

/** Parse schema.prisma text into the model/FK graph (no Prisma client needed). */
export function parseSchemaModels(schemaText: string): GraphModel[] {
  const models: GraphModel[] = [];
  let cur: GraphModel | null = null;
  for (const line of schemaText.split('\n')) {
    const m = line.match(/^model (\w+)\s*\{/);
    if (m) {
      cur = { name: m[1], fks: [] };
      models.push(cur);
      continue;
    }
    if (line.startsWith('}')) {
      cur = null;
      continue;
    }
    if (!cur) continue;
    const r = line.match(/^\s+(\w+)\s+(\w+)(\?|\[\])?\s+@relation\((.*)\)/);
    if (!r) continue;
    const args = r[4];
    const f = args.match(/fields:\s*\[([^\]]+)\]/);
    if (!f) continue; // the other (list) side of the relation
    const optional = r[3] === '?';
    const od = args.match(/onDelete:\s*(\w+)/);
    cur.fks.push({
      relField: r[1],
      fields: f[1].split(',').map((s) => s.trim()),
      to: r[2],
      optional,
      onDelete: (od ? od[1] : defaultOnDelete(optional)) as OnDelete,
    });
  }
  return models;
}

/** Same graph from the generated client's DMMF (what the compiled script uses at runtime). */
export function graphFromDmmf(
  models: ReadonlyArray<{
    name: string;
    fields: ReadonlyArray<{
      name: string;
      kind: string;
      type: string;
      isRequired: boolean;
      relationFromFields?: readonly string[];
      relationOnDelete?: string;
    }>;
  }>,
): GraphModel[] {
  return models.map((m) => ({
    name: m.name,
    fks: m.fields
      .filter((f) => f.kind === 'object' && (f.relationFromFields?.length ?? 0) > 0)
      .map((f) => ({
        relField: f.name,
        fields: [...(f.relationFromFields as string[])],
        to: f.type,
        optional: !f.isRequired,
        onDelete: (f.relationOnDelete as OnDelete) ?? defaultOnDelete(!f.isRequired),
      })),
  }));
}

/**
 * Order in which `names` can be emptied without a FK error: a model is deleted
 * before every model it references (children first). SetNull edges do not
 * constrain the order (the database nulls them). Throws on a cycle.
 */
export function deleteOrder(graph: GraphModel[], names: string[]): string[] {
  const set = new Set(names);
  // blockers.get(parent) = children that must go first
  const blockers = new Map<string, Set<string>>(names.map((n) => [n, new Set<string>()]));
  for (const m of graph) {
    if (!set.has(m.name)) continue;
    for (const fk of m.fks) {
      if (fk.onDelete === 'SetNull' || fk.to === m.name || !set.has(fk.to)) continue;
      blockers.get(fk.to)!.add(m.name);
    }
  }
  const order: string[] = [];
  const remaining = new Set(names);
  while (remaining.size) {
    const ready = [...remaining].filter((n) => [...blockers.get(n)!].every((c) => !remaining.has(c)));
    if (!ready.length) {
      throw new Error(`FK cycle among: ${[...remaining].sort().join(', ')}`);
    }
    for (const n of ready.sort()) {
      order.push(n);
      remaining.delete(n);
    }
  }
  return order;
}

/** Edges from a surviving model (KEEP, or SCOPED survivors) into a model that is (partly) wiped. */
export function edgesIntoWiped(
  graph: GraphModel[],
): Array<{ from: string; fk: Fk; toDisposition: Disposition }> {
  const out: Array<{ from: string; fk: Fk; toDisposition: Disposition }> = [];
  for (const m of graph) {
    const d = dispositionOf(m.name)[0];
    if (d !== 'KEEP' && d !== 'SCOPED') continue;
    for (const fk of m.fks) {
      const td = dispositionOf(fk.to)[0];
      if (td === 'WIPE' || td === 'SCOPED') out.push({ from: m.name, fk, toDisposition: td });
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Scoping (which rows of a SCOPED model go)
// ---------------------------------------------------------------------------

export interface ScopeCtx {
  keepUserIds: string[];
  keepProfileIds: string[];
}

/**
 * Prisma `where` selecting the rows of a SCOPED model that are deleted. For
 * most models it is derived from the model's FKs to User / TraderProfile: a
 * row goes when ANY of those owners is not kept (NULL owners never match).
 */
export function scopeWhere(graph: GraphModel[], model: string, ctx: ScopeCtx): Record<string, unknown> {
  if (model === 'User') return { id: { notIn: ctx.keepUserIds } };
  if (model === 'TraderProfile') return { id: { notIn: ctx.keepProfileIds } };
  if (model === 'UploadedAsset') {
    return {
      OR: [
        { kind: { in: ['RECEIPT', 'VERIFICATION_DOC'] } },
        { uploaderId: { notIn: ctx.keepUserIds } },
      ],
    };
  }
  const g = graph.find((m) => m.name === model);
  const or: Record<string, unknown>[] = [];
  for (const fk of g?.fks ?? []) {
    if (fk.to === 'User') or.push({ [fk.fields[0]]: { notIn: ctx.keepUserIds } });
    else if (fk.to === 'TraderProfile') or.push({ [fk.fields[0]]: { notIn: ctx.keepProfileIds } });
  }
  if (!or.length) throw new Error(`SCOPED model ${model} has no FK to User/TraderProfile and no custom scope`);
  return { OR: or };
}

/** Delegate name on the Prisma client: first letter lower-cased. */
export const delegateName = (model: string) => model.charAt(0).toLowerCase() + model.slice(1);

export function parseDbTarget(url: string | undefined): { host: string; name: string } | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    return { host: u.host, name: decodeURIComponent(u.pathname.replace(/^\//, '')) };
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Runtime
// ---------------------------------------------------------------------------

type Db = Record<string, any>;

const MONTRA_SLUGS = ['montra', 'montra-internal'];

async function main(): Promise<void> {
  // Imported lazily so the pure helpers above load without a generated client.
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { PrismaClient, Prisma } = require('@prisma/client');
  const execute = process.argv.includes('--execute');
  const target = parseDbTarget(process.env.DATABASE_URL);
  if (!target) fail('DATABASE_URL is missing or not a valid URL.');
  console.log(`\nDatabase : ${target!.name}  @ ${target!.host}`);
  console.log(`Mode     : ${execute ? 'EXECUTE (--execute)' : 'DRY RUN (nothing is deleted)'}\n`);

  if (execute && process.env.RESET_CONFIRM !== target!.name) {
    fail(
      `--execute needs RESET_CONFIRM=${target!.name} (the database name above). ` +
        `Got ${process.env.RESET_CONFIRM ? `"${process.env.RESET_CONFIRM}"` : 'nothing'}.`,
    );
  }

  const graph = graphFromDmmf(Prisma.dmmf.datamodel.models);
  // @@ignore models are absent from dmmf; they are classified, and wiped with SQL.
  const cls = checkClassification([...graph.map((m) => m.name), ...Object.keys(RAW_SQL_TABLES)]);
  if (cls.missing.length || cls.duplicated.length || cls.unknown.length) {
    fail(`Classification out of date with the schema: ${JSON.stringify(cls)}`);
  }

  const prisma = new PrismaClient() as Db;
  try {
    // ---- who is kept ------------------------------------------------------
    const admins = await prisma.user.findMany({ where: { role: 'ADMIN' }, select: { id: true, email: true } });
    if (!admins.length) fail('No ADMIN user exists: refusing, nobody could log in afterwards.');

    const keepEmails = (process.env.RESET_KEEP_EMAILS ?? '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    const extra = keepEmails.length
      ? await prisma.user.findMany({ where: { email: { in: keepEmails } }, select: { id: true, email: true } })
      : [];
    const foundEmails = new Set(extra.map((u: any) => String(u.email).toLowerCase()));
    const unmatched = keepEmails.filter((e) => !foundEmails.has(e));
    if (unmatched.length) fail(`RESET_KEEP_EMAILS has no user for: ${unmatched.join(', ')}`);

    const montraProfiles = await prisma.traderProfile.findMany({
      where: { companySlug: { in: MONTRA_SLUGS } },
      select: { id: true, userId: true, companySlug: true },
    });
    const lookalikes = await prisma.traderProfile.findMany({
      where: {
        OR: [{ companyName: { contains: 'montra' } }, { companyName: { contains: 'مونترا' } }],
        companySlug: { notIn: MONTRA_SLUGS },
      },
      select: { companySlug: true, companyName: true, user: { select: { email: true } } },
    });

    const keepUserIds = [
      ...new Set<string>([
        ...admins.map((u: any) => u.id),
        ...extra.map((u: any) => u.id),
        ...montraProfiles.map((p: any) => p.userId),
      ]),
    ];
    const keepProfiles = await prisma.traderProfile.findMany({
      where: { userId: { in: keepUserIds } },
      select: { id: true },
    });
    const ctx: ScopeCtx = { keepUserIds, keepProfileIds: keepProfiles.map((p: any) => p.id) };

    console.log(`Kept users    : ${keepUserIds.length} (admins ${admins.length}, RESET_KEEP_EMAILS ${extra.length}, Montra slug ${montraProfiles.length})`);
    console.log(`Kept profiles : ${ctx.keepProfileIds.length}`);
    if (!montraProfiles.length && !keepEmails.length) {
      console.log('WARNING: no Montra internal supplier found (no companySlug "montra"/"montra-internal", no RESET_KEEP_EMAILS).');
      console.log('         If it exists under another slug it WILL BE WIPED. Pass its user email in RESET_KEEP_EMAILS.');
    }
    for (const l of lookalikes) {
      console.log(`NOT kept (name looks like Montra): ${l.companyName} [${l.companySlug}] ${l.user?.email ?? ''} -> add the email to RESET_KEEP_EMAILS to keep it`);
    }

    // ---- counts -----------------------------------------------------------
    const names: string[] = graph.map((m) => m.name);
    const wipeNames = names.filter((n) => dispositionOf(n)[0] !== 'KEEP');
    const whereFor = (n: string): Record<string, unknown> =>
      dispositionOf(n)[0] === 'SCOPED' ? scopeWhere(graph, n, ctx) : {};
    const delegate = (n: string) => prisma[delegateName(n)];

    const total: Record<string, number> = {};
    const toDelete: Record<string, number> = {};
    for (const n of names) {
      total[n] = await delegate(n).count();
      toDelete[n] = dispositionOf(n)[0] === 'KEEP' ? 0 : await delegate(n).count({ where: whereFor(n) });
    }

    const rawTotal: Record<string, number> = {};
    for (const [m, t] of Object.entries(RAW_SQL_TABLES)) {
      const rows: { c: bigint | number }[] = await prisma.$queryRawUnsafe(`SELECT COUNT(*) AS c FROM \`${t}\``);
      rawTotal[m] = Number(rows[0].c);
    }

    // ---- KEEP rows that would be damaged ---------------------------------
    const problems: string[] = [];
    const nulled: string[] = [];
    for (const e of edgesIntoWiped(graph)) {
      const col = e.fk.fields[0];
      const fromScoped = dispositionOf(e.from)[0] === 'SCOPED';
      const ref: Record<string, unknown> =
        e.toDisposition === 'WIPE' ? { [col]: { not: null } } : { [e.fk.relField]: whereFor(e.fk.to) };
      const where = fromScoped ? { AND: [{ NOT: whereFor(e.from) }, ref] } : ref;
      const n = await delegate(e.from).count({ where });
      if (!n) continue;
      const label = `${e.from}.${e.fk.relField} -> ${e.fk.to} (onDelete ${e.fk.onDelete}): ${n} surviving row(s)`;
      (e.fk.onDelete === 'SetNull' ? nulled : problems).push(label);
    }

    // ---- report -----------------------------------------------------------
    console.log('\nModel                                   disposition   total   delete   keep');
    const pad = (s: string | number, w: number) => String(s).padEnd(w);
    let emptyCount = 0;
    for (const n of names.sort()) {
      if (!total[n]) {
        emptyCount++;
        continue;
      }
      console.log(
        `${pad(n, 40)}${pad(dispositionOf(n)[0], 14)}${pad(total[n], 8)}${pad(toDelete[n], 9)}${total[n] - toDelete[n]}`,
      );
    }
    for (const m of Object.keys(RAW_SQL_TABLES).sort()) {
      if (!rawTotal[m]) {
        emptyCount++;
        continue;
      }
      console.log(`${pad(m + ' (SQL)', 40)}${pad('WIPE', 14)}${pad(rawTotal[m], 8)}${pad(rawTotal[m], 9)}0`);
    }
    console.log(`(${emptyCount} models are empty and not shown)`);
    const sum = (f: (n: string) => number) => names.reduce((a, n) => a + f(n), 0);
    const rawSum = Object.values(rawTotal).reduce((a, c) => a + c, 0);
    console.log(`\nRows total ${sum((n) => total[n]) + rawSum}, to delete ${sum((n) => toDelete[n]) + rawSum}, to keep ${sum((n) => total[n] - toDelete[n])}`);
    if (nulled.length) {
      console.log('\nSurvivors that will have a reference set to NULL (onDelete SetNull):');
      nulled.forEach((l) => console.log(`  - ${l}`));
    }
    if (problems.length) {
      console.log('\nREFUSING - surviving rows reference rows that are being wiped (they would be cascade-deleted or block the delete):');
      problems.forEach((l) => console.log(`  - ${l}`));
      fail('Fix the classification or add the owners to RESET_KEEP_EMAILS.');
    }

    const order = deleteOrder(graph, wipeNames);

    if (!execute) {
      console.log('\nDRY RUN complete. Re-run with --execute and RESET_CONFIRM=<database name> to delete.');
      return;
    }

    // ---- execute ----------------------------------------------------------
    const keepNames = names.filter((n) => dispositionOf(n)[0] === 'KEEP');
    const survivors: Record<string, number> = Object.fromEntries(
      names.map((n) => [n, total[n] - toDelete[n]]),
    );
    console.log('\nDeleting in one transaction...');
    await prisma.$transaction(
      async (tx: Db) => {
        for (const n of order) {
          if (!toDelete[n]) continue;
          const r = await tx[delegateName(n)].deleteMany({ where: whereFor(n) });
          console.log(`  deleted ${pad(r.count, 8)} ${n}`);
        }
        for (const [m, t] of Object.entries(RAW_SQL_TABLES)) {
          if (!rawTotal[m]) continue;
          const c = await tx.$executeRawUnsafe(`DELETE FROM \`${t}\``);
          console.log(`  deleted ${pad(c, 8)} ${m} (SQL)`);
        }
        // Counters that live on kept rows and describe wiped activity.
        const p = await tx.traderProfile.updateMany({
          where: { id: { in: ctx.keepProfileIds } },
          data: {
            commissionBalance: 0, totalSales: 0, totalOrders: 0, rating: 0, ratingCount: 0,
            creditBlocked: false, reliabilityScore: 100, totalRejections: 0, totalDeliveryFailures: 0,
            isFoundingTrader: false, foundingSince: null, isFoundingFactory: false,
            foundingFactorySince: null, foundingFactoryUntil: null,
          },
        });
        const u = await tx.user.updateMany({
          where: { id: { in: keepUserIds } },
          data: { failedDeliveries: 0, trustStatus: 'NORMAL', blockedAt: null },
        });
        console.log(`  reset counters on ${p.count} kept profile(s), ${u.count} kept user(s)`);

        // Safety net: nothing outside the plan may have changed. Roll back otherwise.
        for (const n of names) {
          const now = await tx[delegateName(n)].count();
          if (now !== survivors[n]) {
            throw new Error(`${n}: ${now} rows left, expected ${survivors[n]} - rolling back`);
          }
        }
        for (const t of Object.values(RAW_SQL_TABLES)) {
          const rows: { c: bigint | number }[] = await tx.$queryRawUnsafe(`SELECT COUNT(*) AS c FROM \`${t}\``);
          if (Number(rows[0].c) !== 0) throw new Error(`${t} not empty - rolling back`);
        }
        for (const n of keepNames) {
          if (survivors[n] !== total[n]) throw new Error(`KEEP model ${n} changed - rolling back`);
        }
      },
      { timeout: 15 * 60_000, maxWait: 60_000 },
    );

    console.log('\nDONE. Final counts of non-empty models:');
    for (const n of names.sort()) {
      const c = await delegate(n).count();
      if (c) console.log(`  ${pad(n, 40)}${c}`);
    }
    console.log('\nNext: clear upload folders for the wiped data and restart the backend (runbook).');
  } finally {
    await prisma.$disconnect();
  }
}

function fail(msg: string): never {
  console.error(`\nSTOP: ${msg}\n`);
  process.exit(1);
}

if (require.main === module) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
