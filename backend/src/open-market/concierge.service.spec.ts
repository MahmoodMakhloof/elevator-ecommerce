import { BadRequestException, ConflictException, HttpException } from '@nestjs/common';
import { FakeWhatsAppProvider } from '../whatsapp/testing/fake-provider';
import { readWhatsAppEnv } from '../whatsapp/whatsapp.env';
import { resetMarketSettingsCache } from './market-settings';
import { ConciergeService, trackingText } from './concierge.service';
import { verifyTrackLink } from './request-track-link';

process.env.JWT_SECRET = 'spec-secret-spec-secret-spec-secret-1234';

const NOW = new Date('2026-12-10T12:00:00Z');
const ADMIN = 'admin-1';
const CONV = '5f2b8c1e-9d4a-4e6b-8a71-0c5d2e9f4b01';
const M1 = '6f2b8c1e-9d4a-4e6b-8a71-0c5d2e9f4b11';
const M2 = '6f2b8c1e-9d4a-4e6b-8a71-0c5d2e9f4b12';
const M3 = '6f2b8c1e-9d4a-4e6b-8a71-0c5d2e9f4b13';
const REQ = '7f2b8c1e-9d4a-4e6b-8a71-0c5d2e9f4b21';
const FILE = (n: number, ext = 'jpg') => `1790000000${n}00-aabbccddee0${n}.${ext}`;

type Over = {
  user?: Record<string, unknown> | null;
  conversation?: Record<string, unknown> | null;
  messages?: Array<Record<string, unknown>>;
  adminCount?: number;
  settings?: Record<string, string>;
  createUser?: () => unknown;
  enabled?: boolean;
  bytes?: Buffer | null;
};

function build(over: Over = {}) {
  resetMarketSettingsCache();
  const rows = Object.entries(over.settings ?? {}).map(([key, value]) => ({ key, value }));
  const users = { findUnique: jest.fn(), create: jest.fn() };
  users.findUnique.mockResolvedValue(over.user === undefined ? null : over.user);
  users.create.mockImplementation(over.createUser ?? (async ({ data }: any) => ({ id: 'u-new', locale: data.locale })));
  const prisma: any = {
    systemSetting: { findMany: jest.fn(async () => rows) },
    partRequest: { count: jest.fn(async () => over.adminCount ?? 0), findMany: jest.fn(async () => []) },
    user: users,
    whatsAppConversation: {
      findUnique: jest.fn(async () => (over.conversation === undefined ? { id: CONV, phone: '201012345678', lastInboundAt: new Date(NOW.getTime() - 3_600_000) } : over.conversation)),
      findFirst: jest.fn(async () => over.conversation ?? null),
    },
    whatsAppMessage: { findMany: jest.fn(async (q: any) => (q.select?.body ? [] : over.messages ?? [])) },
  };
  const market: any = { createRequest: jest.fn(async () => ({ id: REQ, reference: 'PR-ABC123', title: 'كارتة' })) };
  const files: any = { uploadMedia: jest.fn(async (_u: any, _f: any, kind: string) => ({ url: `/api/v1/market/files/${kind}-x` })) };
  const storage: any = { getPrivate: jest.fn(async () => (over.bytes === undefined ? Buffer.from('bytes') : over.bytes)) };
  const attribution: any = { recordAdminRequest: jest.fn(async () => true) };
  const provider = new FakeWhatsAppProvider();
  const outbox: any = { enqueue: jest.fn(async () => ({ id: 'm1' })) };
  const env = { ...readWhatsAppEnv({}), enabled: over.enabled ?? true };
  const svc = new ConciergeService(prisma, market, files, storage, attribution, provider, outbox, env);
  return { svc, prisma, market, files, storage, attribution, provider, outbox, users };
}

const dto = (over: Record<string, unknown> = {}): any => ({
  source: 'WHATSAPP',
  phone: '01012345678',
  countryCode: 'EG',
  lines: [{ name: 'كارتة تحكم', quantity: 2 }, { name: 'كونتاكتور' }],
  conversationId: CONV,
  ...over,
});
const rej = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e as HttpException;
  }
  throw new Error('expected a rejection');
};
const code = (e: HttpException) => (e.getResponse() as { code?: string }).code;

describe('concierge: any channel becomes a request', () => {
  beforeEach(() => {
    delete process.env.WA_TPL_REQUEST_TRACKING;
  });

  it('opens the request through createRequest for a NEW phone: a shadow customer, source, lines and the admin id', async () => {
    const { svc, market, users } = build();
    const out = await svc.create(ADMIN, dto(), NOW);
    expect(users.create).toHaveBeenCalledTimes(1);
    const data = users.create.mock.calls[0][0].data;
    expect(data).toMatchObject({ loginPhone: '+201012345678', phone: '+201012345678', role: 'CUSTOMER', isShadow: true, loginPhoneVerifiedAt: null, countryCode: 'EG', locale: 'ar' });
    expect(data.password).not.toBe('');
    expect(data.password).toMatch(/^\$2[aby]\$/); // a bcrypt hash of random bytes: nobody knows a password
    expect(data.email).toBeUndefined();
    const [userId, create, , opts] = market.createRequest.mock.calls[0];
    expect(userId).toBe('u-new');
    expect(create).toMatchObject({ source: 'WHATSAPP', countryCode: 'EG', lines: [{ name: 'كارتة تحكم', quantity: 2 }, { name: 'كونتاكتور' }] });
    expect(opts).toEqual({ createdByAdminId: ADMIN });
    expect(out.customer).toEqual({ id: 'u-new', created: true });
    expect(out.request.reference).toBe('PR-ABC123');
  });

  it('a phone call (PHONE) needs no chat and records the PHONE surface', async () => {
    const { svc, market, attribution } = build();
    await svc.create(ADMIN, dto({ source: 'PHONE', conversationId: undefined, channel: 'ADS', campaign: 'spring' }), NOW);
    expect(market.createRequest.mock.calls[0][1].source).toBe('PHONE');
    expect(attribution.recordAdminRequest).toHaveBeenCalledWith(REQ, { surface: 'PHONE', channel: 'ADS', campaign: 'spring', landingPath: undefined, tags: null }, NOW);
  });

  it('an existing customer account is used as it is (no second user, no shadow)', async () => {
    const { svc, market, users } = build({ user: { id: 'u-real', role: 'CUSTOMER', isActive: true, anonymizedAt: null, locale: 'en' } });
    const out = await svc.create(ADMIN, dto(), NOW);
    expect(users.create).not.toHaveBeenCalled();
    expect(market.createRequest.mock.calls[0][0]).toBe('u-real');
    expect(out.customer).toEqual({ id: 'u-real', created: false });
  });

  it('never opens requests on an admin / finance / disabled account', async () => {
    for (const user of [{ role: 'ADMIN' }, { role: 'FINANCE' }, { role: 'CUSTOMER', isActive: false }, { role: 'CUSTOMER', anonymizedAt: new Date() }]) {
      const { svc, market } = build({ user: { id: 'u', isActive: true, anonymizedAt: null, locale: 'ar', ...user } });
      const e = await rej(svc.create(ADMIN, dto(), NOW));
      expect(e).toBeInstanceOf(ConflictException);
      expect(code(e)).toBe('CUSTOMER_NOT_ELIGIBLE');
      expect(market.createRequest).not.toHaveBeenCalled();
    }
  });

  it('a concurrent creation of the same phone resolves to that account', async () => {
    const dup = Object.assign(new Error('dup'), { code: 'P2002' });
    const { svc, users, market } = build({ createUser: () => Promise.reject(dup) });
    users.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 'u-raced', role: 'CUSTOMER', isActive: true, anonymizedAt: null, locale: 'ar' });
    const out = await svc.create(ADMIN, dto(), NOW);
    expect(market.createRequest.mock.calls[0][0]).toBe('u-raced');
    expect(out.customer.created).toBe(false);
  });

  it('refuses a phone that is not the conversation\'s and an invalid phone, before touching any account', async () => {
    const { svc, users, market } = build();
    expect(code(await rej(svc.create(ADMIN, dto({ phone: '01099999999' }), NOW)))).toBe('PHONE_MISMATCH');
    expect(code(await rej(svc.create(ADMIN, dto({ phone: '12' }), NOW)))).toBe('INVALID_PHONE');
    expect(users.create).not.toHaveBeenCalled();
    expect(market.createRequest).not.toHaveBeenCalled();
  });

  it('copies the chosen photos and the voice note into the CUSTOMER\'s own files, then the request carries them', async () => {
    const messages = [
      { id: M1, mediaFile: FILE(1), mediaKind: 'IMAGE' },
      { id: M2, mediaFile: FILE(2, 'ogg'), mediaKind: 'VOICE' },
    ];
    const { svc, files, market, storage, prisma } = build({ messages });
    await svc.create(ADMIN, dto({ mediaMessageIds: [M1, M2] }), NOW);
    // only messages of THIS conversation, inbound
    expect(prisma.whatsAppMessage.findMany.mock.calls[0][0].where).toMatchObject({ conversationId: CONV, direction: 'IN' });
    expect(storage.getPrivate).toHaveBeenCalledWith(`whatsapp-media/${FILE(1)}`);
    // uploaded AS the customer (not as the admin): that is what makes assertOwnMedia hold
    expect(files.uploadMedia.mock.calls.map((c: any[]) => [c[0], c[2]])).toEqual([[{ id: 'u-new' }, 'photo'], [{ id: 'u-new' }, 'voice']]);
    const create = market.createRequest.mock.calls[0][1];
    expect(create.images).toEqual(['/api/v1/market/files/photo-x']);
    expect(create.voiceNoteUrl).toBe('/api/v1/market/files/voice-x');
  });

  it('refuses files that are not inbound photos / voice notes of this chat — and creates no account for them', async () => {
    // M3 belongs to another conversation: the query returns only M1
    const a = build({ messages: [{ id: M1, mediaFile: FILE(1), mediaKind: 'IMAGE' }] });
    expect(code(await rej(a.svc.create(ADMIN, dto({ mediaMessageIds: [M1, M3] }), NOW)))).toBe('MEDIA_NOT_ALLOWED');
    expect(a.users.create).not.toHaveBeenCalled();
    expect(a.market.createRequest).not.toHaveBeenCalled();
    // a text message (no media) picked as media
    const b = build({ messages: [{ id: M1, mediaFile: null, mediaKind: null }] });
    expect(code(await rej(b.svc.create(ADMIN, dto({ mediaMessageIds: [M1] }), NOW)))).toBe('MEDIA_NOT_ALLOWED');
    // an unsafe stored name never reaches storage
    const c = build({ messages: [{ id: M1, mediaFile: '../../etc/passwd', mediaKind: 'IMAGE' }] });
    expect(code(await rej(c.svc.create(ADMIN, dto({ mediaMessageIds: [M1] }), NOW)))).toBe('MEDIA_NOT_ALLOWED');
    expect(c.storage.getPrivate).not.toHaveBeenCalled();
  });

  it('media needs the conversation, and a request carries one voice note', async () => {
    const a = build();
    expect(code(await rej(a.svc.create(ADMIN, dto({ source: 'PHONE', conversationId: undefined, mediaMessageIds: [M1] }), NOW)))).toBe('MEDIA_NEEDS_CONVERSATION');
    const b = build({ messages: [{ id: M1, mediaFile: FILE(1, 'ogg'), mediaKind: 'VOICE' }, { id: M2, mediaFile: FILE(2, 'ogg'), mediaKind: 'VOICE' }] });
    expect(code(await rej(b.svc.create(ADMIN, dto({ mediaMessageIds: [M1, M2] }), NOW)))).toBe('ONE_VOICE_NOTE');
  });

  it('a file that vanished from storage is skipped, the request still opens', async () => {
    const { svc, market } = build({ messages: [{ id: M1, mediaFile: FILE(1), mediaKind: 'IMAGE' }], bytes: null });
    const out = await svc.create(ADMIN, dto({ mediaMessageIds: [M1] }), NOW);
    expect(out.skippedMedia).toBe(1);
    expect(market.createRequest.mock.calls[0][1].images).toBeUndefined();
  });

  it('is capped per admin per hour by the setting (429, nothing created)', async () => {
    const { svc, users, market } = build({ adminCount: 3, settings: { 'market.conciergeRequestsPerHour': '3' } });
    const e = await rej(svc.create(ADMIN, dto(), NOW));
    expect(e.getStatus()).toBe(429);
    expect(code(e)).toBe('CONCIERGE_RATE_LIMIT');
    expect(users.create).not.toHaveBeenCalled();
    expect(market.createRequest).not.toHaveBeenCalled();
  });

  it('the first tagged chat message (#QR-/#C-) rides along as attribution', async () => {
    const { svc, prisma, attribution } = build();
    prisma.whatsAppMessage.findMany.mockImplementation(async (q: any) => (q.select?.body ? [{ body: 'مرحبا #QR-ABCD2345' }] : []));
    await svc.create(ADMIN, dto(), NOW);
    expect(attribution.recordAdminRequest.mock.calls[0][1].tags).toEqual({ qrCode: 'ABCD2345' });
  });

  describe('customer notification', () => {
    it('sends the approved template with the signed link as its button, valid for the setting', async () => {
      process.env.WA_TPL_REQUEST_TRACKING = 'montra_request_tracking';
      const { svc, provider, outbox } = build({ settings: { 'market.trackLinkTtlHours': '24' } });
      const out = await svc.create(ADMIN, dto(), NOW);
      expect(out.notified).toEqual({ sent: true, via: 'TEMPLATE' });
      const call = provider.calls.find((c) => c[0] === 'sendTemplate')!;
      expect(call[1]).toBe('201012345678@c.us');
      const tpl: any = call[2];
      expect(tpl.name).toBe('montra_request_tracking');
      expect(tpl.params[0]).toBe('PR-ABC123');
      const v: any = verifyTrackLink(tpl.buttonParam, NOW.getTime() + 1000);
      expect(v.ok).toBe(true);
      expect(v.requestId).toBe(REQ);
      expect(v.expiresAt.getTime()).toBe(Math.floor((NOW.getTime() + 24 * 3_600_000) / 1000) * 1000);
      expect(out.trackingUrl.endsWith(`/t/${tpl.buttonParam}`)).toBe(true);
      expect(outbox.enqueue).not.toHaveBeenCalled();
    });

    it('without the template env: plain text through the outbox while the 24h window is open', async () => {
      const { svc, outbox, provider } = build();
      const out = await svc.create(ADMIN, dto(), NOW);
      expect(out.notified).toEqual({ sent: true, via: 'TEXT' });
      expect(provider.calls.some((c) => c[0] === 'sendTemplate')).toBe(false);
      const arg = outbox.enqueue.mock.calls[0][0];
      expect(arg).toMatchObject({ conversationId: CONV, kind: 'AGENT', sentByUserId: ADMIN });
      expect(arg.body).toContain(out.trackingUrl);
    });

    it('no template and no open window (or no chat at all): the request still opens, the admin gets the link and the reason', async () => {
      const old = build({ conversation: { id: CONV, phone: '201012345678', lastInboundAt: new Date(NOW.getTime() - 3 * 86_400_000) } });
      const a = await old.svc.create(ADMIN, dto(), NOW);
      expect(a.notified).toEqual({ sent: false, reason: 'NO_TEMPLATE' });
      expect(a.trackingUrl).toContain('/t/');
      const phone = build({ conversation: null });
      const b = await phone.svc.create(ADMIN, dto({ source: 'PHONE', conversationId: undefined }), NOW);
      expect(b.notified).toEqual({ sent: false, reason: 'NO_TEMPLATE' });
      expect(phone.market.createRequest).toHaveBeenCalled();
    });

    it('a failing template falls back to text, WhatsApp disabled or notify:false sends nothing — never failing the request', async () => {
      process.env.WA_TPL_REQUEST_TRACKING = 'montra_request_tracking';
      const a = build();
      a.provider.failSendText = new Error('template rejected');
      expect((await a.svc.create(ADMIN, dto(), NOW)).notified).toEqual({ sent: true, via: 'TEXT' });
      const off = build({ enabled: false });
      expect((await off.svc.create(ADMIN, dto(), NOW)).notified).toEqual({ sent: false, reason: 'WHATSAPP_DISABLED' });
      const quiet = build();
      expect((await quiet.svc.create(ADMIN, dto({ notify: false }), NOW)).notified).toEqual({ sent: false, reason: 'NOT_REQUESTED' });
      expect(quiet.provider.calls.some((c) => c[0] === 'sendTemplate')).toBe(false);
    });

    it('the text exists in both languages', () => {
      expect(trackingText('ar', 'PR-1', 'https://x/t/a')).toContain('طلبك رقم PR-1');
      expect(trackingText('en', 'PR-1', 'https://x/t/a')).toContain('Your request PR-1');
    });
  });

  it('lookup tells a new number, a shadow customer and a real account apart', async () => {
    const a = build();
    expect(await a.svc.lookup('01012345678', 'EG')).toMatchObject({ phone: '+201012345678', exists: false, shadow: false });
    const b = build({ user: { id: 'u1', name: 'X', role: 'CUSTOMER', isShadow: true, claimedAt: null, locale: 'ar' } });
    expect(await b.svc.lookup('01012345678', 'EG')).toMatchObject({ exists: true, shadow: true });
    const c = build({ user: { id: 'u1', name: 'X', role: 'CUSTOMER', isShadow: true, claimedAt: new Date(), locale: 'ar' } });
    expect(await c.svc.lookup('01012345678', 'EG')).toMatchObject({ exists: true, shadow: false });
    expect(code(await rej(a.svc.lookup('abc', 'EG')))).toBe('INVALID_PHONE');
  });

  it('a bad request body is a 400, not a crash', async () => {
    const { svc } = build();
    expect(await rej(svc.create(ADMIN, dto({ phone: '' }), NOW))).toBeInstanceOf(BadRequestException);
  });
});
