import {
  BidRow,
  bidForBidder,
  bidderKind,
  biddingOpen,
  bidsForOwner,
  sealedEnvelopesForOwner,
  bidsRevealed,
  cancelRefundPlan,
  canTransition,
  deadlineOutcome,
  deadlineProblem,
  detectTenderFile,
  earlyClosePlan,
  feesFor,
  feesForTender,
  isCabinTender,
  mayReadTenderFile,
  nextStatus,
  normalizeService,
  normalizeServices,
  splitServices,
  storedServiceVariants,
  parseFeesByCountry,
  parseTenderSettings,
  roundMoney,
  tenderFilenameFromUrl,
  tenderTeaser,
  validateFeesByCountry,
  walletKeys,
} from './tender-policy';
import { pushDataFor } from '../notifications/notification-push-route';

const NOW = new Date('2026-12-01T10:00:00Z');
const H = 3_600_000;

describe('tender state machine', () => {
  it('follows DRAFT → PENDING_PAYMENT → OPEN → CLOSED → AWARDED', () => {
    expect(nextStatus('DRAFT', 'REQUEST_PAYMENT')).toBe('PENDING_PAYMENT');
    expect(nextStatus('DRAFT', 'PUBLISH')).toBe('OPEN');
    expect(nextStatus('PENDING_PAYMENT', 'PUBLISH')).toBe('OPEN');
    expect(nextStatus('OPEN', 'CLOSE')).toBe('CLOSED');
    expect(nextStatus('OPEN', 'EXPIRE')).toBe('EXPIRED_NO_BIDS');
    expect(nextStatus('CLOSED', 'AWARD')).toBe('AWARDED');
  });

  it('refuses skipping steps and leaving final states', () => {
    expect(canTransition('DRAFT', 'AWARD')).toBe(false);
    expect(canTransition('OPEN', 'AWARD')).toBe(false);
    expect(canTransition('DRAFT', 'CLOSE')).toBe(false);
    expect(canTransition('AWARDED', 'CANCEL')).toBe(false);
    expect(canTransition('CANCELLED', 'PUBLISH')).toBe(false);
    expect(canTransition('EXPIRED_NO_BIDS', 'CANCEL')).toBe(false);
    for (const s of ['DRAFT', 'PENDING_PAYMENT', 'OPEN', 'CLOSED'] as const) expect(canTransition(s, 'CANCEL')).toBe(true);
  });

  it('reveals bids only once closed', () => {
    expect(bidsRevealed('OPEN')).toBe(false);
    expect(bidsRevealed('PENDING_PAYMENT')).toBe(false);
    expect(bidsRevealed('CANCELLED')).toBe(false);
    expect(bidsRevealed('EXPIRED_NO_BIDS')).toBe(false);
    expect(bidsRevealed('CLOSED')).toBe(true);
    expect(bidsRevealed('AWARDED')).toBe(true);
  });

  it('accepts bids only while open, visible and before the deadline', () => {
    const deadline = new Date(NOW.getTime() + H);
    expect(biddingOpen({ status: 'OPEN', deadline }, NOW)).toBe(true);
    expect(biddingOpen({ status: 'OPEN', deadline, hiddenAt: NOW }, NOW)).toBe(false);
    expect(biddingOpen({ status: 'OPEN', deadline: NOW }, NOW)).toBe(false);
    expect(biddingOpen({ status: 'CLOSED', deadline }, NOW)).toBe(false);
  });
});

describe('fees', () => {
  const settings = parseTenderSettings({
    'tenders.creationFee': '500',
    'tenders.entryFee': '150',
    'tenders.feesByCountry': '{"SA":{"creation":200,"entry":75.5}}',
  });

  it('uses the plain settings for Egypt and the map for other countries', () => {
    expect(feesFor(settings, 'EG')).toEqual({ creation: 500, entry: 150 });
    expect(feesFor(settings, 'sa')).toEqual({ creation: 200, entry: 75.5 });
  });

  it('refuses a country without configured fees (never charges EGP amounts in another currency)', () => {
    expect(feesFor(settings, 'KW')).toBeNull();
  });

  it('a country missing from the map is free while tenders are free (fees 0), never refused', () => {
    const free = parseTenderSettings({ 'tenders.creationFee': '0', 'tenders.entryFee': '0', 'tenders.feesByCountry': '{"SA":{"creation":200,"entry":100}}' });
    expect(feesFor(free, 'KW')).toEqual({ creation: 0, entry: 0 });
    expect(feesFor(free, 'SA')).toEqual({ creation: 200, entry: 100 });
    expect(feesFor(parseTenderSettings({}), 'AE')).toEqual({ creation: 0, entry: 0 });
  });

  it('lets the map override Egypt', () => {
    const s = parseTenderSettings({ 'tenders.creationFee': '500', 'tenders.feesByCountry': '{"EG":{"creation":0,"entry":0}}' });
    expect(feesFor(s, 'EG')).toEqual({ creation: 0, entry: 0 });
  });

  it('defaults: enabled, free, 24 h … 90 days; bad values fall back', () => {
    const s = parseTenderSettings({ 'tenders.creationFee': 'abc', 'tenders.minDurationHours': '-3' });
    expect(s.enabled).toBe(true);
    expect(s.defaultFees).toEqual({ creation: 0, entry: 0 });
    expect(s.minDurationHours).toBe(1);
    expect(s.maxDurationDays).toBe(90);
    expect(parseTenderSettings({ 'tenders.enabled': '0' }).enabled).toBe(false);
  });

  it('ignores malformed map entries and validates the admin textarea', () => {
    expect(parseFeesByCountry('not json')).toEqual({});
    expect(parseFeesByCountry('{"SA":{"creation":-1,"entry":1},"AE":{"creation":1,"entry":2}}')).toEqual({ AE: { creation: 1, entry: 2 } });
    expect(validateFeesByCountry('')).toBeNull();
    expect(validateFeesByCountry('{"SA":{"creation":200,"entry":100}}')).toBeNull();
    expect(validateFeesByCountry('{oops')).toContain('JSON');
    expect(validateFeesByCountry('{"sa":{"creation":1,"entry":1}}')).toContain('sa');
    expect(validateFeesByCountry('{"SA":{"creation":1}}')).toContain('SA.entry');
  });

  it('rounds to the currency minor units', () => {
    expect(roundMoney(10.4567, 2)).toBe(10.46);
    expect(roundMoney(10.4567, 3)).toBe(10.457);
    expect(roundMoney(10.6, 0)).toBe(11);
  });

  it('checks the deadline window', () => {
    const s = { minDurationHours: 24, maxDurationDays: 90 };
    expect(deadlineProblem(new Date(NOW.getTime() + 2 * H), NOW, s)).toBe('TOO_SOON');
    expect(deadlineProblem(new Date(NOW.getTime() + 91 * 24 * H), NOW, s)).toBe('TOO_FAR');
    expect(deadlineProblem(new Date('x'), NOW, s)).toBe('INVALID');
    expect(deadlineProblem(new Date(NOW.getTime() + 3 * 24 * H), NOW, s)).toBeNull();
  });
});

describe('refund rules', () => {
  it('customer cancels before anyone joined → creation fee back', () => {
    expect(cancelRefundPlan({ joinedCount: 0, by: 'CUSTOMER' })).toEqual({ refundCreation: true, refundEntries: 'NONE' });
  });

  it('customer cancels after a company joined → creation fee kept, every entry fee back', () => {
    expect(cancelRefundPlan({ joinedCount: 2, by: 'CUSTOMER' })).toEqual({ refundCreation: false, refundEntries: 'ALL' });
  });

  it('admin cancel refunds entries; creation follows the rule unless decided explicitly', () => {
    expect(cancelRefundPlan({ joinedCount: 2, by: 'ADMIN' })).toEqual({ refundCreation: false, refundEntries: 'ALL' });
    expect(cancelRefundPlan({ joinedCount: 2, by: 'ADMIN', adminRefundCreation: true })).toEqual({ refundCreation: true, refundEntries: 'ALL' });
    expect(cancelRefundPlan({ joinedCount: 0, by: 'ADMIN', adminRefundCreation: false })).toEqual({ refundCreation: false, refundEntries: 'NONE' });
  });

  it('deadline: no bids → EXPIRED_NO_BIDS with the creation fee back; bids → CLOSED, no refund', () => {
    expect(deadlineOutcome(0)).toEqual({ status: 'EXPIRED_NO_BIDS', plan: { refundCreation: true, refundEntries: 'NONE' } });
    expect(deadlineOutcome(3)).toEqual({ status: 'CLOSED', plan: { refundCreation: false, refundEntries: 'NONE' } });
  });

  it('early close refunds only companies that had not bid', () => {
    expect(earlyClosePlan()).toEqual({ refundCreation: false, refundEntries: 'WITHOUT_BID' });
  });

  it('one wallet key per payment for the fee and one for its refund', () => {
    expect(walletKeys.fee('p1')).toBe('tender-fee:p1');
    expect(walletKeys.refund('p1')).toBe('tender-refund:p1');
    expect(walletKeys.refund('p1')).toBe(walletKeys.refund('p1'));
    expect(walletKeys.fee('p1')).not.toBe(walletKeys.refund('p1'));
  });
});

describe('who may bid', () => {
  const trader = { isActive: true, marketMutedAt: null, marketMutedUntil: null };

  it('verified companies on any tender', () => {
    expect(bidderKind({ verifiedCompany: true, trader: null }, { hasSupply: false }, NOW)).toBe('COMPANY');
  });

  it('approved traders only when SUPPLY is wanted', () => {
    expect(bidderKind({ verifiedCompany: false, trader }, { hasSupply: true }, NOW)).toBe('TRADER');
    expect(bidderKind({ verifiedCompany: false, trader }, { hasSupply: false }, NOW)).toBeNull();
  });

  it('not inactive, anonymized or muted traders; a lapsed mute is fine', () => {
    expect(bidderKind({ verifiedCompany: false, trader: { ...trader, isActive: false } }, { hasSupply: true }, NOW)).toBeNull();
    expect(bidderKind({ verifiedCompany: false, trader: { ...trader, anonymizedAt: NOW } }, { hasSupply: true }, NOW)).toBeNull();
    expect(bidderKind({ verifiedCompany: false, trader: { ...trader, marketMutedAt: NOW } }, { hasSupply: true }, NOW)).toBeNull();
    expect(bidderKind({ verifiedCompany: false, trader: { ...trader, marketMutedAt: NOW, marketMutedUntil: new Date(NOW.getTime() + H) } }, { hasSupply: true }, NOW)).toBeNull();
    expect(bidderKind({ verifiedCompany: false, trader: { ...trader, marketMutedAt: new Date(0), marketMutedUntil: new Date(NOW.getTime() - H) } }, { hasSupply: true }, NOW)).toBe('TRADER');
  });

  it('cabin design requests for quotes: cabin factories only, never companies or parts traders', () => {
    const factory = { ...trader, isCabinManufacturer: true };
    expect(bidderKind({ verifiedCompany: false, trader: factory }, { hasSupply: false, cabin: true }, NOW)).toBe('TRADER');
    expect(bidderKind({ verifiedCompany: true, trader: null }, { hasSupply: false, cabin: true }, NOW)).toBeNull();
    expect(bidderKind({ verifiedCompany: false, trader }, { hasSupply: true, cabin: true }, NOW)).toBeNull();
    expect(bidderKind({ verifiedCompany: false, trader: { ...factory, isActive: false } }, { hasSupply: false, cabin: true }, NOW)).toBeNull();
  });

  it('cabin requests for quotes are free whatever the tender fees', () => {
    expect(isCabinTender(['cabin-manufacturing'])).toBe(true);
    expect(isCabinTender(['installation', 'SUPPLY'])).toBe(false);
    const s = parseTenderSettings({});
    expect(feesForTender({ ...s, defaultFees: { creation: 100, entry: 50 } }, 'EG', ['cabin-manufacturing'])).toEqual({ creation: 0, entry: 0 });
  });

  it('technicians (not verified companies, no trader profile) never', () => {
    expect(bidderKind({ verifiedCompany: false, trader: null }, { hasSupply: true }, NOW)).toBeNull();
  });

  it('normalizes the services list: tender-only upper case, legacy values → slugs, slugs lower case', () => {
    expect(normalizeServices(['supply', 'INSTALLATION', 'SUPPLY', 'Motor-Rewinding', null, 'bad slug!', 'installation'])).toEqual([
      'SUPPLY',
      'installation',
      'motor-rewinding',
    ]);
    expect(normalizeServices(['MAINTENANCE', 'REPAIR', 'MODERNIZATION', 'other'])).toEqual(['maintenance', 'repair', 'modernization', 'OTHER']);
    expect(normalizeServices('SUPPLY')).toEqual([]);
    expect(normalizeService('-x')).toBeNull();
  });

  it('splits services and lists the stored variants of a slug', () => {
    expect(splitServices(['SUPPLY', 'scaffolding', 'OTHER'])).toEqual({ tenderOnly: ['SUPPLY', 'OTHER'], slugs: ['scaffolding'] });
    expect(storedServiceVariants('installation')).toEqual(['installation', 'INSTALLATION']);
    expect(storedServiceVariants('scaffolding')).toEqual(['scaffolding']);
  });
});

describe('sealed bids', () => {
  const bid = (id: string, participantId: string, total: number, status: 'SUBMITTED' | 'WITHDRAWN' = 'SUBMITTED'): BidRow => ({
    id,
    participantId,
    totalAmount: { toString: () => String(total) },
    breakdown: [{ service: 'SUPPLY', amount: total }],
    lines: null,
    executionDays: 30,
    warranty: '12 months',
    paymentTerms: '50% advance',
    notes: 'call 01012345678',
    status,
    submittedAt: NOW,
    updatedAt: NOW,
  });
  const bids = [bid('b1', 'p1', 900), bid('b2', 'p2', 700), bid('b3', 'p3', 100, 'WITHDRAWN')];

  it('owner/admin before close: counts only — nothing that carries an amount or terms', () => {
    for (const s of ['OPEN', 'PENDING_PAYMENT', 'CANCELLED', 'EXPIRED_NO_BIDS', 'DRAFT'] as const) {
      const v = bidsForOwner(s, bids);
      expect(v).toEqual({ revealed: false, bidsCount: 2 });
      const json = JSON.stringify(v);
      expect(json).not.toContain('900');
      expect(json).not.toContain('700');
      expect(json).not.toContain('advance');
    }
  });

  it('after close: submitted bids, cheapest first, withdrawn left out', () => {
    const v = bidsForOwner('CLOSED', bids);
    expect(v.revealed).toBe(true);
    if (!v.revealed) return;
    expect(v.bids.map((b) => b.id)).toEqual(['b2', 'b1']);
    expect(v.bids[0].totalAmount).toBe(700);
    expect(v.bids[0].breakdown).toEqual([{ service: 'SUPPLY', amount: 700 }]);
    expect(JSON.stringify(v)).not.toContain('b3');
  });

  it('sealed envelopes while OPEN: who and when only, earliest first, withdrawn left out', () => {
    const later = new Date(NOW.getTime() + H);
    const rows = [{ ...bids[0], submittedAt: later }, bids[1], bids[2]];
    const v = sealedEnvelopesForOwner('OPEN', rows);
    expect(v).toEqual([
      { participantId: 'p2', submittedAt: NOW },
      { participantId: 'p1', submittedAt: later },
    ]);
    const json = JSON.stringify(v);
    for (const leak of ['900', '700', 'advance', '12 months', '0101', 'SUPPLY', 'b1', 'b2']) expect(json).not.toContain(leak);
  });

  it('no envelopes outside OPEN (revealed bids or nothing replace them)', () => {
    for (const s of ['CLOSED', 'AWARDED', 'CANCELLED', 'EXPIRED_NO_BIDS', 'DRAFT', 'PENDING_PAYMENT'] as const) {
      expect(sealedEnvelopesForOwner(s, bids)).toEqual([]);
    }
  });

  it('a bidder gets their own bid and nobody else’s', () => {
    expect(bidForBidder(bids[0], 'p1').totalAmount).toBe(900);
    expect(() => bidForBidder(bids[0], 'p2')).toThrow();
  });

  it('the teaser has no description, files, lines or customer', () => {
    const teaser = tenderTeaser({
      id: 't1', reference: 'TN-ABC', title: 'Tower', services: ['INSTALLATION'], countryCode: 'EG', regionId: null,
      deadline: NOW, createdAt: NOW, publishedAt: NOW, status: 'OPEN', entryFee: { toString: () => '150' }, currency: 'EGP',
      currencyDecimals: 2, _count: { items: 3, files: 2 },
      ...({ description: 'secret spec', customerId: 'u1', siteVisitNote: 'gate code' } as any),
    });
    expect(teaser.linesCount).toBe(3);
    expect(teaser.entryFee).toBe(150);
    const json = JSON.stringify(teaser);
    expect(json).not.toContain('secret');
    expect(json).not.toContain('u1');
    expect(json).not.toContain('gate');
  });

  it('push data for tender notices never carries amounts, and routes owner vs bidder', () => {
    const owner = pushDataFor({ id: 'n1', type: 'SYSTEM_ALERT', metadata: { tenderId: 't1', tenderRole: 'owner' } }, 'customer');
    const bidder = pushDataFor({ id: 'n2', type: 'SYSTEM_ALERT', metadata: { tenderId: 't1', tenderRole: 'bidder' } }, 'customer');
    expect(owner).toEqual({ screen: 'tender', id: 't1', notificationId: 'n1' });
    expect(bidder).toEqual({ screen: 'tender-bid', id: 't1', notificationId: 'n2' });
  });
});

describe('tender files', () => {
  const head = (s: string | number[]) => (typeof s === 'string' ? Buffer.from(s, 'latin1') : Buffer.from(s));

  it('accepts office, drawing, zip and image files whose bytes match the extension', () => {
    expect(detectTenderFile('spec.pdf', head('%PDF-1.7 ...'))?.ext).toBe('pdf');
    expect(detectTenderFile('boq.xlsx', head([0x50, 0x4b, 0x03, 0x04, 0, 0]))?.ext).toBe('xlsx');
    expect(detectTenderFile('old.xls', head([0xd0, 0xcf, 0x11, 0xe0, 0xa1]))?.ext).toBe('xls');
    expect(detectTenderFile('plan.DWG', head('AC1032....'))?.ext).toBe('dwg');
    expect(detectTenderFile('lines.csv', head('name,qty\nrail,4\n'))?.ext).toBe('csv');
    expect(detectTenderFile('photo.jpeg', head([0xff, 0xd8, 0xff, 0xe0]))?.ext).toBe('jpg');
  });

  it('refuses renamed or active content', () => {
    expect(detectTenderFile('evil.pdf', head('MZ\x90\x00'))).toBeNull();
    expect(detectTenderFile('page.csv', head('<html><script>x</script>'))).toBeNull();
    expect(detectTenderFile('run.exe', head('MZ\x90\x00'))).toBeNull();
    expect(detectTenderFile('noext', head('%PDF'))).toBeNull();
  });

  it('parses only our file URLs', () => {
    expect(tenderFilenameFromUrl('/api/v1/tender-files/1764583200000-0123456789abcdef.pdf')).toBe('1764583200000-0123456789abcdef.pdf');
    expect(tenderFilenameFromUrl('https://x/api/v1/tender-files/1764583200000-0123456789abcdef.xlsx?x=1')).toBe('1764583200000-0123456789abcdef.xlsx');
    expect(tenderFilenameFromUrl('/uploads/1764583200000-0123456789abcdef.pdf')).toBeNull();
    expect(tenderFilenameFromUrl('/api/v1/tender-files/../../etc/passwd')).toBeNull();
  });

  const base = { isAdmin: false, viewerJoined: false, bidOwnerId: null as string | null };
  it('tender files: owner, paid entrants, admins — not teaser viewers', () => {
    const file = { uploaderId: 'owner', tenderId: 't1', bidId: null };
    const tender = { customerId: 'owner', status: 'OPEN' as const };
    expect(mayReadTenderFile({ ...base, viewerId: 'owner', file, tender })).toBe(true);
    expect(mayReadTenderFile({ ...base, viewerId: 'co', file, tender, viewerJoined: true })).toBe(true);
    expect(mayReadTenderFile({ ...base, viewerId: 'co', file, tender })).toBe(false);
    expect(mayReadTenderFile({ ...base, viewerId: 'adm', file, tender, isAdmin: true })).toBe(true);
  });

  it('bid files: the bidder always; the owner and admins only after close', () => {
    const file = { uploaderId: 'co', tenderId: null, bidId: 'b1' };
    const open = { customerId: 'owner', status: 'OPEN' as const };
    const closed = { customerId: 'owner', status: 'CLOSED' as const };
    expect(mayReadTenderFile({ ...base, viewerId: 'co', file, tender: open, bidOwnerId: 'co' })).toBe(true);
    expect(mayReadTenderFile({ ...base, viewerId: 'owner', file, tender: open, bidOwnerId: 'co' })).toBe(false);
    expect(mayReadTenderFile({ ...base, viewerId: 'adm', file, tender: open, bidOwnerId: 'co', isAdmin: true })).toBe(false);
    expect(mayReadTenderFile({ ...base, viewerId: 'owner', file, tender: closed, bidOwnerId: 'co' })).toBe(true);
    expect(mayReadTenderFile({ ...base, viewerId: 'co2', file, tender: closed, bidOwnerId: 'co', viewerJoined: true })).toBe(false);
  });

  it('unattached uploads: only the uploader', () => {
    const file = { uploaderId: 'u1', tenderId: null, bidId: null };
    expect(mayReadTenderFile({ ...base, viewerId: 'u1', file, tender: null })).toBe(true);
    expect(mayReadTenderFile({ ...base, viewerId: 'u2', file, tender: null })).toBe(false);
  });
});
