import { createMockPrisma } from '../../test/helpers/prisma.mock';
import { AccountToolsService } from '../chat/agent/account-tools.service';
import { LoginLinkService } from '../auth/login-link.service';
import { cardsAsData, hideSignInLinks, withSignInLink } from './whatsapp-account-tools';
import { NO_ACCOUNT_YET, WhatsAppBotToolsService } from './whatsapp-bot-tools';
import { WhatsAppLinkService } from './whatsapp-link.service';
import { readWhatsAppEnv } from './whatsapp.env';

const CHAT = '201012345678@c.us';
const PHONE = '+201012345678';
const env = { ...readWhatsAppEnv({}), enabled: true };
const user = (o: object = {}) => ({ id: 'u1', name: 'أحمد', role: 'CUSTOMER', isActive: true, anonymizedAt: null, ...o });

describe('the account of a chat', () => {
  let prisma: ReturnType<typeof createMockPrisma>;
  let link: WhatsAppLinkService;
  const by = (map: Record<string, any>) => prisma.user.findUnique.mockImplementation(async ({ where }: any) => map[where.whatsappChatId ? 'linked' : 'phone'] ?? null);
  beforeEach(() => {
    prisma = createMockPrisma(['user', 'traderProfile', 'whatsAppConversation']);
    prisma.whatsAppConversation.findUnique.mockResolvedValue({ phone: '201012345678', displayName: 'Ahmed' });
    prisma.traderProfile.findUnique.mockResolvedValue(null);
    link = new WhatsAppLinkService(prisma as any, {} as any, env);
  });

  it('is the linked one, else the one that signs in with the number', async () => {
    by({ linked: user({ id: 'l' }), phone: user({ id: 'p' }) });
    expect(await link.accountForChat(CHAT)).toMatchObject({ id: 'l' });
    by({ phone: user({ id: 'p' }) });
    expect(await link.accountForChat(CHAT)).toMatchObject({ id: 'p' });
    expect(prisma.user.findUnique).toHaveBeenLastCalledWith(expect.objectContaining({ where: { loginPhone: PHONE } }));
  });

  it('is never staff or a disabled account, and none is opened over them', async () => {
    for (const u of [user({ role: 'ADMIN' }), user({ role: 'FINANCE' }), user({ isActive: false }), user({ anonymizedAt: new Date() })]) {
      by({ phone: u });
      expect(await link.accountForChat(CHAT)).toBeNull();
      expect(await link.ensureAccountForChat(CHAT)).toBeNull();
    }
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it('opens one for a new number, linked to the chat and unverified until they sign in', async () => {
    by({});
    prisma.user.create.mockResolvedValue(user({ isShadow: true }));
    prisma.user.update.mockResolvedValue({});
    expect(await link.accountForChat(CHAT)).toBeNull();
    expect(prisma.user.create).not.toHaveBeenCalled();
    expect(await link.ensureAccountForChat(CHAT)).toMatchObject({ id: 'u1', role: 'CUSTOMER' });
    expect(prisma.user.create.mock.calls[0][0].data).toMatchObject({ name: 'Ahmed', loginPhone: PHONE, isShadow: true, loginPhoneVerifiedAt: null });
    expect(prisma.user.update.mock.calls[0][0].data).toMatchObject({ whatsappChatId: CHAT, whatsappNotify: true });
  });

  it('opens nothing when WhatsApp did not tell us the number', async () => {
    by({});
    prisma.whatsAppConversation.findUnique.mockResolvedValue({ phone: null, displayName: 'x' });
    expect(await link.ensureAccountForChat('abc@lid')).toBeNull();
    expect(prisma.user.create).not.toHaveBeenCalled();
  });
});

describe('account tools in the chat', () => {
  const T0 = new Date('2026-12-21T10:00:00Z');
  const later = new Date(T0.getTime() + 60_000);
  const setup = (opts: { account?: any; waiting?: any[]; lastInboundAt?: Date } = {}) => {
    const prisma = createMockPrisma(['order', 'whatsAppConversation']);
    prisma.whatsAppConversation.findUnique.mockResolvedValue({ lastInboundAt: opts.lastInboundAt ?? later });
    const account = opts.account === undefined ? { id: 'u1', name: 'أ', role: 'CUSTOMER' } : opts.account;
    const link = { accountForChat: jest.fn(async () => account), ensureAccountForChat: jest.fn(async () => account ?? { id: 'new', name: 'أ', role: 'CUSTOMER' }) };
    const session = { execute: jest.fn(async () => ({ ok: true })), drainCards: jest.fn(() => []) };
    const accounts = {
      forUser: jest.fn(() => session),
      store: { waiting: jest.fn(async () => opts.waiting ?? []) },
      confirmAction: jest.fn(async () => ({ status: 'DONE', message: 'تم', cards: [{ kind: 'done', title: 'تم', link: { web: '/orders/1' } }] })),
      cancelAction: jest.fn(async () => ({ status: 'CANCELLED', message: 'اتلغى', cards: [] })),
    };
    const logins = { create: jest.fn(async () => ({ url: 'https://montralift.com/enter#SECRET', expiresInMinutes: 15 })) };
    const moduleRef = { get: (t: unknown) => { if (t === AccountToolsService) return accounts; if (t === LoginLinkService) return logins; throw new Error('missing'); } };
    const service = new WhatsAppBotToolsService(prisma as any, {} as any, link as any, env, moduleRef as any);
    return { tools: service.forChat(CHAT, account), link, accounts, session, logins };
  };
  const action = (via?: string) => ({ id: 'a1', createdAt: T0, payload: { type: 'cancel_order', args: {}, locale: 'ar', ...(via ? { via } : {}) } });

  it('declares each tool once, and a trader gets the trader tools', () => {
    const names = setup().tools.declarations.map((d) => d.name);
    expect(new Set(names).size).toBe(names.length);
    expect(names).toEqual(expect.arrayContaining(['place_order', 'create_used_listing', 'confirm_action', 'send_sign_in_link']));
    expect(names).not.toContain('send_offer');
    expect(setup({ account: { id: 't', name: 'ت', role: 'TRADER' } }).tools.declarations.map((d) => d.name)).toContain('send_offer');
  });

  it('acts for the account of the number, whatever the model passes', async () => {
    const { tools, accounts } = setup();
    await tools.execute('cancel_order', { order: 'O-1', userId: 'someone' });
    expect(accounts.forUser).toHaveBeenCalledWith({ id: 'u1', role: 'CUSTOMER', channel: 'whatsapp' }, expect.anything());
  });

  it('reading never opens an account; asking for something does', async () => {
    const { tools, link } = setup({ account: null });
    expect(await tools.execute('get_my_wallet', {})).toEqual(NO_ACCOUNT_YET);
    expect(link.ensureAccountForChat).not.toHaveBeenCalled();
    await tools.execute('save_my_address', { governorate: 'القاهرة', city: 'م', street: 'ش' });
    expect(link.ensureAccountForChat).toHaveBeenCalledWith(CHAT);
  });

  it('runs a prepared action only after the customer wrote again', async () => {
    const early = setup({ waiting: [action('whatsapp')], lastInboundAt: T0 });
    expect(await early.tools.execute('confirm_action', { decision: 'CONFIRM' })).toMatchObject({ ok: false, code: 'NEEDS_CONFIRMATION' });
    expect(early.accounts.confirmAction).not.toHaveBeenCalled();
    const ok = setup({ waiting: [action('whatsapp')] });
    expect(await ok.tools.execute('confirm_action', { decision: 'CONFIRM' })).toMatchObject({ ok: true, status: 'DONE', links: [{ link: 'https://montralift.com/orders/1' }] });
    const no = setup({ waiting: [action('whatsapp')] });
    expect(await no.tools.execute('confirm_action', { decision: 'CANCEL' })).toMatchObject({ status: 'CANCELLED' });
    expect(no.accounts.confirmAction).not.toHaveBeenCalled();
  });

  it('never runs an action prepared on the site, or an unclear decision', async () => {
    const site = setup({ waiting: [action()] });
    expect(await site.tools.execute('confirm_action', { decision: 'CONFIRM' })).toMatchObject({ code: 'NOTHING_PENDING' });
    const odd = setup({ waiting: [action('whatsapp')] });
    expect(await odd.tools.execute('confirm_action', {})).toMatchObject({ code: 'INVALID_ARGS' });
    expect(odd.accounts.confirmAction).not.toHaveBeenCalled();
  });

  it('sends the sign-in link under the reply without showing it to the model', async () => {
    const { tools } = setup();
    const res = await tools.execute('send_sign_in_link', { page: 'orders' });
    expect(JSON.stringify(res)).not.toContain('SECRET');
    expect(withSignInLink('أهلًا', tools.signInLink)).toContain('/enter#SECRET');
    expect(hideSignInLinks('x https://montralift.com/enter#SECRET y')).toBe('x https://montralift.com/enter#… y');
  });

  it('turns cards into absolute links', () => {
    expect(cardsAsData([{ kind: 'contact', title: 'أ', phone: '+20', whatsappUrl: null, link: { portal: '/dashboard' } } as any], 'https://c', 'https://t')).toEqual([{ title: 'أ', phone: '+20', whatsapp: null, link: 'https://t/dashboard' }]);
  });
});
