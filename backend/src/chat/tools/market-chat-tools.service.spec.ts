import { MarketChatToolsService } from './market-chat-tools.service';

/** «جهّز طلب عرض سعر» on WhatsApp: what is known of a catalogue product is never asked. */
describe('MarketChatToolsService.prepareQuote', () => {
  const lock = { id: 'i1', slug: 'كالون-باب', name: 'Door lock', nameAr: 'كالون باب', categoryId: 'c-lock', category: { name: 'Locks', nameAr: 'كوالين' } };
  const wire = { id: 'i2', slug: 'واير-8', name: 'Rope 8', nameAr: 'واير 8 مم', categoryId: 'c-rope', category: { name: 'Ropes', nameAr: 'وايرات' } };
  const saved = jest.fn();
  const prisma: any = {
    user: { findUnique: jest.fn().mockResolvedValue({ countryCode: 'EG' }) },
    country: { findMany: jest.fn().mockResolvedValue([{ code: 'EG', nameAr: 'مصر' }]) },
    category: { findMany: jest.fn().mockResolvedValue([{ id: 'c-lock', name: 'Locks', nameAr: 'كوالين' }]) },
    chatMarketPhoto: { findMany: jest.fn().mockResolvedValue([]) },
    chatMarketDraft: { create: saved },
    item: { findMany: jest.fn() },
  };
  const service = new MarketChatToolsService(prisma, {} as any, {} as any, {} as any);
  const prepare = (args: any) => service.prepareQuote('chat', 'u1', args);
  const payload = () => saved.mock.calls.at(-1)[0].data.payload;

  beforeEach(() => {
    saved.mockReset().mockResolvedValue({ id: 'd1' });
    prisma.item.findMany.mockResolvedValue([]);
  });

  it('one catalogue product: the request is for that product by its own name, and its section is not asked', async () => {
    prisma.item.findMany.mockResolvedValue([lock]);
    const res: any = await prepare({ lines: [{ name: 'كالون', itemId: 'i1', quantity: 3, notes: 'فتحة يمين' }], city: 'طنطا' });
    expect(res).toMatchObject({ ok: true, draftId: 'd1', summary: { lines: ['كالون باب × 3'], category: 'كوالين', city: 'طنطا', country: 'مصر' } });
    expect(payload()).toMatchObject({ storeItemId: 'i1', quantity: 3, customerNote: 'فتحة يمين', countryCode: 'EG', city: 'طنطا', source: 'WHATSAPP' });
    expect(payload().lines).toBeUndefined();
  });

  it('knows it by its exact name too, when the id is gone from the conversation', async () => {
    prisma.item.findMany.mockResolvedValue([lock]);
    expect(await prepare({ lines: [{ name: 'كالون باب' }] })).toMatchObject({ ok: true });
    expect(payload()).toMatchObject({ storeItemId: 'i1', quantity: 1 });
  });

  it('several catalogue products: each line brings its own name and section', async () => {
    prisma.item.findMany.mockResolvedValue([wire, lock]);
    expect(await prepare({ lines: [{ name: 'كالون باب', quantity: 2 }, { name: 'واير', itemId: 'واير-8', quantity: 50 }] })).toMatchObject({ ok: true });
    expect(payload().storeItemId).toBeUndefined();
    expect(payload().lines).toEqual([
      expect.objectContaining({ kind: 'PART', name: 'كالون باب', quantity: 2, categoryId: 'c-lock' }),
      expect.objectContaining({ kind: 'PART', name: 'واير 8 مم', quantity: 50, categoryId: 'c-rope' }),
    ]);
    expect(payload().lines[1].itemId).toBeUndefined();
  });

  it('a part of no catalogue is still asked about', async () => {
    expect(await prepare({ lines: [{ name: 'قطعة غريبة', itemId: 'nope' }] })).toMatchObject({ ok: false, needs: ['category'] });
    expect(saved).not.toHaveBeenCalled();
    expect(await prepare({ lines: [{ name: 'قطعة غريبة' }], category: 'كوالين' })).toMatchObject({ ok: true, summary: { category: 'كوالين' } });
    expect(payload()).toMatchObject({ categoryId: 'c-lock', lines: [expect.objectContaining({ name: 'قطعة غريبة' })] });
  });
});
