import { createMockPrisma } from '../../test/helpers/prisma.mock';
import { WhatsAppInboundService } from './whatsapp-inbound.service';
import { readWhatsAppEnv } from './whatsapp.env';
import { FakeWhatsAppProvider } from './testing/fake-provider';
import { WA_MEDIA_DIR } from './wa-media';

/** Concierge item 1: inbound photos and voice notes are kept privately so the admin can open a request from them. */
describe('WhatsAppInboundService keeps inbound media', () => {
  const NOW = new Date('2026-12-10T12:00:00Z');
  const CHAT = '201111111111@c.us';
  const URL_ = 'meta-media:123';
  const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x00, 0x01]);
  const OGG = Buffer.concat([Buffer.from('OggS'), Buffer.alloc(20)]);
  const env = { ...readWhatsAppEnv({}), enabled: true };

  let prisma: ReturnType<typeof createMockPrisma>;
  let provider: FakeWhatsAppProvider;
  let storage: { put: jest.Mock; delete: jest.Mock };
  let bot: { reply: jest.Mock };

  const conversation = { id: 'c1', chatId: CHAT, phone: '201111111111', displayName: 'أحمد', traderId: null, mode: 'BOT', humanUntil: null, unread: 0 };
  const media = (mimetype: string) => ({
    id: 'false_201111111111@c.us_AAA',
    from: CHAT,
    fromMe: false,
    body: '',
    hasMedia: true,
    media: { url: URL_, mimetype },
    _data: {},
  });
  const build = (withStorage = true) =>
    new WhatsAppInboundService(
      prisma as any,
      provider,
      { markStatus: jest.fn() } as any,
      { get: jest.fn().mockResolvedValue({ botEnabled: true, handoffHours: 12 }) } as any,
      { linkByCode: jest.fn(), optOut: jest.fn().mockResolvedValue(false), optOutCustomer: jest.fn().mockResolvedValue(false) } as any,
      bot as any,
      { enqueue: jest.fn().mockResolvedValue({ id: 'out' }) } as any,
      { handoff: jest.fn(), notifyAdmin: jest.fn() } as any,
      { withLock: jest.fn((_n: string, _t: number, fn: () => Promise<unknown>) => fn()) } as any,
      env,
      withStorage ? (storage as any) : undefined,
    );

  beforeEach(() => {
    prisma = createMockPrisma(['whatsAppMessage', 'whatsAppConversation']);
    provider = new FakeWhatsAppProvider();
    storage = { put: jest.fn().mockResolvedValue(null), delete: jest.fn().mockResolvedValue(undefined) };
    bot = { reply: jest.fn().mockResolvedValue('replied') };
    prisma.whatsAppMessage.findUnique.mockResolvedValue(null);
    prisma.whatsAppMessage.findFirst.mockResolvedValue(null);
    prisma.whatsAppMessage.create.mockResolvedValue({ id: 'in1' });
    prisma.whatsAppMessage.update.mockResolvedValue({});
    prisma.whatsAppConversation.findUnique.mockResolvedValue(conversation);
    prisma.whatsAppConversation.upsert.mockResolvedValue(conversation);
    prisma.whatsAppConversation.update.mockResolvedValue(conversation);
  });

  it('stores a photo privately, marks the message IMAGE and still gives the bot the same bytes (one download)', async () => {
    provider.media[URL_] = JPEG;
    expect(await build().processMessage(media('image/jpeg'), NOW)).toBe('image');
    const [key, body, mime, visibility] = storage.put.mock.calls[0];
    expect(key).toMatch(new RegExp(`^${WA_MEDIA_DIR}/[0-9]+-[a-f0-9]{12}\\.jpg$`));
    expect(body).toBe(JPEG);
    expect(mime).toBe('image/jpeg');
    expect(visibility).toBe('private');
    expect(prisma.whatsAppMessage.update).toHaveBeenCalledWith({
      where: { id: 'in1' },
      data: { mediaFile: key.split('/')[1], mediaKind: 'IMAGE', mediaMime: 'image/jpeg' },
    });
    expect(bot.reply).toHaveBeenCalledWith(expect.anything(), NOW, { mimeType: 'image/jpeg', data: JPEG.toString('base64') });
    expect(provider.calls.filter((c) => c[0] === 'downloadMedia')).toHaveLength(1);
  });

  it('keeps a voice note as VOICE (by its bytes) and the conversation flow is unchanged', async () => {
    provider.media[URL_] = OGG;
    expect(await build().processMessage(media('audio/ogg'), NOW)).toBe('media');
    expect(storage.put.mock.calls[0][0]).toMatch(/\.ogg$/);
    expect(prisma.whatsAppMessage.update).toHaveBeenCalledWith({
      where: { id: 'in1' },
      data: expect.objectContaining({ mediaKind: 'VOICE', mediaMime: 'audio/ogg' }),
    });
  });

  it('keeps nothing whose bytes are not a photo or a voice note (the declared type proves nothing)', async () => {
    provider.media[URL_] = Buffer.from('%PDF-1.7 not a photo at all');
    await build().processMessage(media('image/jpeg'), NOW);
    expect(storage.put).not.toHaveBeenCalled();
    expect(prisma.whatsAppMessage.update).not.toHaveBeenCalled();
  });

  it('does not download documents or video, and never fails the message when storage or the download fails', async () => {
    await build().processMessage(media('application/pdf'), NOW);
    expect(provider.calls.some((c) => c[0] === 'downloadMedia')).toBe(false);

    provider.media[URL_] = JPEG;
    storage.put.mockRejectedValueOnce(new Error('R2 down'));
    expect(await build().processMessage({ ...media('image/jpeg'), id: 'false_2' }, NOW)).toBe('image');
    expect(prisma.whatsAppMessage.update).not.toHaveBeenCalled();

    provider.failDownload = new Error('Meta 500');
    await expect(build().processMessage({ ...media('audio/ogg'), id: 'false_3' }, NOW)).resolves.toBe('media');
  });

  it('without storage nothing is kept and behaviour is the old one', async () => {
    provider.media[URL_] = JPEG;
    expect(await build(false).processMessage(media('image/jpeg'), NOW)).toBe('image');
    expect(storage.put).not.toHaveBeenCalled();
  });
});
