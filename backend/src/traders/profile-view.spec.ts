import { MEMBER_PROFILE_FIELDS, memberProfileView, ownerProfileView } from './profile-view';

/** A full trader_profiles row as getMyProfile returns it (with the owner user). */
const row = () => ({
  id: 'biz1',
  userId: 'owner1',
  companyName: 'Lift Co',
  companySlug: 'lift-co',
  logo: '/uploads/logo.png',
  phone: '+201000000000',
  countryCode: 'EG',
  isVerified: true,
  isActive: true,
  rating: 4.5,
  ratingCount: 3,
  isSupplier: true,
  isCabinManufacturer: false,
  creditBlocked: false,
  commercialRecord: 'CR-1',
  taxId: 'TAX-1',
  commissionBalance: '120.0000',
  creditLimit: '5000.0000',
  defaultCommissionRate: 2.5,
  customCommissionRate: 1,
  whatsappChatId: 'chat-1',
  whatsappPhone: '+201111111111',
  whatsappNotify: true,
  whatsappLinkCode: 'ABC123',
  whatsappLinkCodeExpires: new Date('2026-12-07T10:00:00Z'),
  marketMuteReason: 'spam',
  reliabilityScore: 90,
  user: { id: 'owner1', email: 'owner@example.com', phone: '+201222222222', name: 'Owner' },
  _count: { supplierListings: 4 },
});

const PRIVATE = [
  'whatsappLinkCode',
  'whatsappLinkCodeExpires',
  'whatsappChatId',
  'whatsappPhone',
  'commercialRecord',
  'taxId',
  'user',
  'userId',
  'defaultCommissionRate',
  'customCommissionRate',
  'marketMuteReason',
  'reliabilityScore',
];

describe('GET /traders/me projections', () => {
  it('owner: everything except commission rates and the WhatsApp link code', () => {
    const v = ownerProfileView(row(), '5000');
    expect(v.whatsappLinkCode).toBeUndefined();
    expect(v.whatsappLinkCodeExpires).toBeUndefined();
    expect(v.defaultCommissionRate).toBeUndefined();
    expect(v.customCommissionRate).toBeUndefined();
    // The owner's settings page still reads its own private fields.
    expect(v.taxId).toBe('TAX-1');
    expect(v.whatsappNotify).toBe(true);
    expect(v.commissionBalance).toBe('120.0000');
    expect(v.effectiveCreditLimit).toBe('5000');
  });

  it.each(['SALES', 'ACCOUNTS'])('%s member: none of the owner-private fields', (role) => {
    const v = memberProfileView(row(), '5000', role);
    for (const k of PRIVATE) expect(k in v).toBe(false);
  });

  it('member: what the member UIs read (name, logo, flags, capabilities, contact)', () => {
    const v = memberProfileView(row(), '5000', 'SALES');
    expect(v).toEqual({
      id: 'biz1',
      companyName: 'Lift Co',
      companySlug: 'lift-co',
      logo: '/uploads/logo.png',
      phone: '+201000000000',
      countryCode: 'EG',
      isVerified: true,
      isActive: true,
      rating: 4.5,
      ratingCount: 3,
      isSupplier: true,
      isCabinManufacturer: false,
      creditBlocked: false,
    });
  });

  it('SALES gets no credit figures; ACCOUNTS (money.read) does', () => {
    const sales = memberProfileView(row(), '5000', 'SALES');
    expect('commissionBalance' in sales).toBe(false);
    expect('creditLimit' in sales).toBe(false);
    expect('effectiveCreditLimit' in sales).toBe(false);
    const accounts = memberProfileView(row(), '5000', 'ACCOUNTS');
    expect(accounts.commissionBalance).toBe('120.0000');
    expect(accounts.creditLimit).toBe('5000.0000');
    expect(accounts.effectiveCreditLimit).toBe('5000');
  });

  it('unknown role is treated like the least privileged member (default-deny)', () => {
    const v = memberProfileView(row(), '5000', 'OWNERX');
    expect('commissionBalance' in v).toBe(false);
  });

  it('the member allow-list never names a private field', () => {
    for (const k of PRIVATE) expect((MEMBER_PROFILE_FIELDS as readonly string[]).includes(k)).toBe(false);
  });
});
