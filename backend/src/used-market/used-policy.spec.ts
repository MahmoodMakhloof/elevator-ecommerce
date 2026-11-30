import {
  canRenew,
  capBlock,
  detectSafetySubtype,
  expiresAtFrom,
  isDueToExpire,
  makeReference,
  maskListingText,
  matchWantedSellers,
  needsReReview,
  normalizePrice,
  parseUsedSettings,
  replyListingOk,
  safetyGate,
  sellerBadge,
  sellerDisplayName,
  sellerMuted,
  sellerTransitionAllowed,
  validateSafetyPolicy,
  SellerCandidate,
} from './used-policy';

const NOW = new Date('2026-12-01T10:00:00Z');
const DAY = 86_400_000;

describe('used-policy settings', () => {
  it('uses defaults for empty values', () => {
    const s = parseUsedSettings({});
    expect(s.enabled).toBe(true);
    expect(s.listingDays).toBe(60);
    expect(s.maxActive).toBe(30);
    expect(s.postsPerDay).toBe(10);
    expect(s.safetyPolicy).toBe('APPROVAL');
    expect(s.featuredEnabled).toBe(false);
  });
  it('reads and clamps stored values', () => {
    const s = parseUsedSettings({
      'usedMarket.enabled': '0',
      'usedMarket.listingDays': '9999',
      'usedMarket.maxActive': '5',
      'usedMarket.safetyPolicy': 'block',
      'usedMarket.featuredEnabled': '1',
    });
    expect(s.enabled).toBe(false);
    expect(s.listingDays).toBe(365);
    expect(s.maxActive).toBe(5);
    expect(s.safetyPolicy).toBe('BLOCK');
    expect(s.featuredEnabled).toBe(true);
  });
  it('validates the safety policy value', () => {
    expect(validateSafetyPolicy('APPROVAL')).toBeNull();
    expect(validateSafetyPolicy('block')).toBeNull();
    expect(validateSafetyPolicy('OPEN')).not.toBeNull();
  });
});

describe('used-policy safety gating', () => {
  it('detects safety words in Arabic and English', () => {
    expect(detectSafetySubtype('جافرنير سرعة 1 م/ث')).toBe('GOVERNOR');
    expect(detectSafetySubtype('باراشوت تقدمي')).toBe('SAFETY_GEAR');
    expect(detectSafetySubtype('Used door lock Fermator')).toBe('DOOR_LOCK');
    expect(detectSafetySubtype('ماكينة بفرامل')).toBe('BRAKE');
    expect(detectSafetySubtype('ماكينة مع فرامل')).toBe('BRAKE');
    expect(detectSafetySubtype('مصدر الكهرباء 380 فولت')).toBeNull();
    expect(detectSafetySubtype('مصد زيتي')).toBe('BUFFER');
    expect(detectSafetySubtype('كنترول مستعمل بحالة جيدة')).toBeNull();
  });
  it('publishes ordinary categories at once, only flagging safety words', () => {
    expect(safetyGate({ categorySafety: false, title: 'باب أوتوماتيك' }, 'APPROVAL')).toEqual({ allowed: true, critical: false, needsReview: false, flag: false });
    expect(safetyGate({ categorySafety: false, title: 'ماكينة', description: 'مع فرامل' }, 'BLOCK')).toEqual({ allowed: true, critical: false, needsReview: false, flag: true });
  });
  it('holds safety categories for review under APPROVAL (no certificate required)', () => {
    expect(safetyGate({ categorySafety: true }, 'APPROVAL')).toEqual({ allowed: true, critical: true, needsReview: true, flag: false });
  });
  it('refuses safety categories under BLOCK', () => {
    expect(safetyGate({ categorySafety: true }, 'BLOCK')).toEqual({ allowed: false, code: 'SAFETY_BLOCKED' });
  });
  it('sends an approved safety listing back to review when what was approved changes', () => {
    expect(needsReReview({ safetyCritical: true, status: 'ACTIVE' }, ['price', 'quantity'], true)).toBe(false);
    expect(needsReReview({ safetyCritical: true, status: 'ACTIVE' }, ['categoryId'], true)).toBe(true);
    expect(needsReReview({ safetyCritical: true, status: 'ACTIVE' }, ['documents'], true)).toBe(true);
    expect(needsReReview({ safetyCritical: false, status: 'ACTIVE' }, ['description'], true)).toBe(true);
    expect(needsReReview({ safetyCritical: true, status: 'ACTIVE' }, ['description'], false)).toBe(false);
  });
});

describe('used-policy sellers and limits', () => {
  it('gives badges and verification', () => {
    expect(sellerBadge({ role: 'TRADER', proType: null, proVerifiedAt: null, trader: { isActive: true, isVerified: false } })).toEqual({
      kind: 'TRADER',
      verified: true,
    });
    expect(sellerBadge({ role: 'CABIN_MANUFACTURER', proType: null, proVerifiedAt: null, trader: { isActive: true, isVerified: true } }).kind).toBe('FACTORY');
    expect(sellerBadge({ role: 'CUSTOMER', proType: 'COMPANY', proVerifiedAt: NOW })).toEqual({ kind: 'COMPANY', verified: true });
    expect(sellerBadge({ role: 'CUSTOMER', proType: 'TECHNICIAN', proVerifiedAt: null })).toEqual({ kind: 'INDIVIDUAL', verified: false });
    expect(sellerBadge({ role: 'TRADER', proType: null, proVerifiedAt: null, trader: { isActive: false, isVerified: true } }).verified).toBe(false);
  });
  it('applies the same anti-spam caps to everyone', () => {
    const s = parseUsedSettings({ 'usedMarket.maxActive': '30', 'usedMarket.postsPerDay': '10' });
    expect(capBlock(29, 9, s)).toBeNull();
    expect(capBlock(30, 0, s)).toBe('USED_LISTING_CAP');
    expect(capBlock(3, 10, s)).toBe('USED_DAILY_CAP');
  });
  it('tells muted sellers', () => {
    expect(sellerMuted(null, NOW)).toBe(false);
    expect(sellerMuted({ mutedAt: NOW, mutedUntil: null }, NOW)).toBe(true);
    expect(sellerMuted({ mutedAt: NOW, mutedUntil: new Date(NOW.getTime() - 1) }, NOW)).toBe(false);
  });
  it('shows a short public name', () => {
    expect(sellerDisplayName({ traderName: 'مؤسسة النور', name: 'Ali Hassan' })).toBe('مؤسسة النور');
    expect(sellerDisplayName({ name: 'أحمد محمد علي' })).toBe('أحمد');
  });
});

describe('used-policy expiry and status', () => {
  it('expires live listings past their date', () => {
    expect(isDueToExpire({ status: 'ACTIVE', expiresAt: new Date(NOW.getTime() - 1) }, NOW)).toBe(true);
    expect(isDueToExpire({ status: 'SOLD', expiresAt: new Date(NOW.getTime() - 1) }, NOW)).toBe(false);
    expect(isDueToExpire({ status: 'ACTIVE', expiresAt: expiresAtFrom(NOW, 60) }, NOW)).toBe(false);
  });
  it('renews expired listings and live ones close to expiry', () => {
    expect(canRenew({ status: 'EXPIRED', expiresAt: NOW }, NOW)).toBe(true);
    expect(canRenew({ status: 'ACTIVE', expiresAt: new Date(NOW.getTime() + 3 * DAY) }, NOW)).toBe(true);
    expect(canRenew({ status: 'ACTIVE', expiresAt: new Date(NOW.getTime() + 30 * DAY) }, NOW)).toBe(false);
    expect(canRenew({ status: 'EXPIRED', expiresAt: NOW, hiddenAt: NOW }, NOW)).toBe(false);
    expect(canRenew({ status: 'SOLD', expiresAt: NOW }, NOW)).toBe(true);
    expect(canRenew({ status: 'PENDING_REVIEW', expiresAt: NOW }, NOW)).toBe(false);
  });
  it('allows only the seller transitions', () => {
    expect(sellerTransitionAllowed('ACTIVE', 'RESERVED')).toBe(true);
    expect(sellerTransitionAllowed('RESERVED', 'ACTIVE')).toBe(true);
    expect(sellerTransitionAllowed('RESERVED', 'SOLD')).toBe(true);
    expect(sellerTransitionAllowed('PENDING_REVIEW', 'ACTIVE')).toBe(false);
    expect(sellerTransitionAllowed('SOLD', 'ACTIVE')).toBe(false);
  });
  it('always requires a price, rounded to the currency', () => {
    expect(normalizePrice(null)).toEqual({ ok: false, code: 'PRICE_REQUIRED' });
    expect(normalizePrice(1234.5678, 3)).toEqual({ ok: true, price: 1234.568 });
    expect(normalizePrice(1234.5, 0)).toEqual({ ok: true, price: 1235 });
    expect(normalizePrice(-5)).toEqual({ ok: false, code: 'BAD_PRICE' });
  });
});

describe('used-policy masking', () => {
  const l = { title: 'ماكينة مونتناري — كلمني 01012345678', description: 'واتساب +966551234567 أو a@b.com', brand: 'Montanari', model: 'M1' };
  it('masks contacts for buyers who did not reveal', () => {
    const m = maskListingText(l, 'other', '[x]');
    expect(m.title).toBe('ماكينة مونتناري — كلمني [x]');
    expect(m.description).toBe('واتساب [x] أو [x]');
    expect(m.brand).toBe('Montanari');
    expect(m.contactMasked).toBe(true);
  });
  it('leaves the text for the seller, admins and revealed buyers', () => {
    for (const v of ['seller', 'admin', 'revealed'] as const) {
      const m = maskListingText(l, v);
      expect(m.title).toBe(l.title);
      expect(m.contactMasked).toBe(false);
    }
  });
  it('does not flag clean text', () => {
    const m = maskListingText({ title: 'باب 80 سم', description: 'السعر 12500', brand: null, model: null }, 'other');
    expect(m.contactMasked).toBe(false);
    expect(m.description).toBe('السعر 12500');
  });
});

describe('used-policy wanted-ad matching', () => {
  const base: SellerCandidate = { userId: 'x', countries: ['EG'], categoryIds: [], verified: false, rating: 0, muted: false };
  const c = (o: Partial<SellerCandidate>): SellerCandidate => ({ ...base, ...o });
  it('matches sellers with live listings in the category and country, ranked', () => {
    const ids = matchWantedSellers(
      { buyerUserId: 'buyer', countryCode: 'EG', categoryId: 'doors' },
      [
        c({ userId: 'low', categoryIds: ['doors'], rating: 2 }),
        c({ userId: 'verified', categoryIds: ['doors'], verified: true }),
        c({ userId: 'high', categoryIds: ['doors'], rating: 5 }),
        c({ userId: 'other-country', countries: ['SA'], categoryIds: ['doors'] }),
        c({ userId: 'other-cat', categoryIds: ['cabins'] }),
        c({ userId: 'muted', categoryIds: ['doors'], muted: true }),
        c({ userId: 'buyer', categoryIds: ['doors'] }),
      ],
      10,
    );
    expect(ids).toEqual(['verified', 'high', 'low']);
  });
  it('reaches any seller with listings when the ad has no category, capped', () => {
    const ids = matchWantedSellers(
      { buyerUserId: 'b', countryCode: 'EG', categoryId: null },
      [c({ userId: 'a', categoryIds: ['cabins'], rating: 3 }), c({ userId: 'b2', categoryIds: ['doors'], rating: 4 }), c({ userId: 'none' })],
      1,
    );
    expect(ids).toEqual(['b2']);
  });
  it('checks a reply listing', () => {
    const l = { sellerUserId: 's', status: 'ACTIVE' as const, hiddenAt: null, removedAt: null, countryCode: 'EG' };
    expect(replyListingOk(l, 's', 'EG')).toBe(true);
    expect(replyListingOk(l, 'other', 'EG')).toBe(false);
    expect(replyListingOk({ ...l, status: 'SOLD' }, 's', 'EG')).toBe(false);
    expect(replyListingOk(l, 's', 'SA')).toBe(false);
    expect(replyListingOk(null, 's', 'EG')).toBe(false);
  });
  it('makes references', () => {
    expect(makeReference('UL', () => 0)).toBe('UL-AAAAAA');
    expect(makeReference('UW')).toMatch(/^UW-[A-Z2-9]{6}$/);
  });
});
