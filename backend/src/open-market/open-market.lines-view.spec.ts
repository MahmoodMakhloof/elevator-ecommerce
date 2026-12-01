import { OpenMarketService, fileRefs, maskFiles, maskOffer, offerFigures } from './open-market.service';
import { requestHeadline, traderHeadline } from './market-text';

const P = '[hidden]';

/** What each side reads of multi-line requests and offers. */
describe('open market: lines as each side sees them', () => {
  it('names a multi-line request with its line count in notices', () => {
    expect(requestHeadline('باب أوتوماتيك', 1, 'ar')).toBe('باب أوتوماتيك');
    expect(requestHeadline('باب أوتوماتيك', 5, 'ar')).toBe('باب أوتوماتيك (عدد البنود: 5)');
    expect(requestHeadline('Door', 5, 'en')).toBe('Door (5 items)');
    expect(requestHeadline('Door', null, 'en')).toBe('Door');
    expect(traderHeadline('باب 01012345678', 2, 'en')).not.toContain('01012345678');
  });

  it('offer figures: total, lines sum, discount and coverage', () => {
    const lineItems = [
      { line: 1, unitPrice: 100, quantity: 2, subtotal: 200 },
      { line: 3, unitPrice: 50, quantity: 1, subtotal: 50 },
    ];
    expect(offerFigures({ minPrice: '230.000', lineItems }, 4)).toEqual({
      total: 230,
      linesSum: 250,
      discount: 20,
      coverage: { priced: 2, of: 4, full: false },
    });
    // A legacy options offer on a single-part request.
    expect(offerFigures({ minPrice: 85000, lineItems: null }, 1)).toEqual({
      total: 85000,
      linesSum: null,
      discount: 0,
      coverage: { priced: 1, of: 1, full: true },
    });
  });

  it('masks line notes and the attachment name for the customer before reveal', () => {
    const o = maskOffer(
      {
        note: null,
        origin: null,
        options: [{ label: '', price: 230 }],
        lineItems: [{ line: 1, unitPrice: 100, subtotal: 200, note: 'واتساب 0551234567' }],
        attachment: { url: '/api/v1/market/files/1-a.xlsx', name: 'سعر 01012345678.xlsx', size: 10, mime: 'x' },
      },
      P,
    );
    expect(o.contactMasked).toBe(true);
    expect(o.lineItems![0].note).toBe(`واتساب ${P}`);
    expect(o.attachment!.name).toBe(`سعر ${P}.xlsx`);
    expect(o.attachment!.url).toBe('/api/v1/market/files/1-a.xlsx');

    const clean = maskOffer({ note: 'إيطالي', origin: null, options: [{ label: '', price: 1 }], lineItems: null, attachment: null }, P);
    expect(clean.contactMasked).toBe(false);
    expect(clean.attachment).toBeNull();
    expect(clean.lineItems).toBeNull();
  });

  it('reads stored file references defensively', () => {
    expect(fileRefs(null)).toEqual([]);
    expect(fileRefs([{ url: 'u', name: 'n', size: 1, mime: 'm' }, { nope: 1 }, 'x'])).toHaveLength(1);
    expect(fileRefs({ url: 'u', name: 'n' })).toHaveLength(1);
    expect(maskFiles([{ url: 'u', name: 'mail a@b.com list.pdf', size: 1, mime: 'm' }], P)[0].name).toBe(`mail ${P} list.pdf`);
  });
});

describe('open market: the admin view of a multi-line request', () => {
  it('returns lines, files and per-offer line prices, totals and file, unmasked', async () => {
    const row = {
      id: 'r1', title: 'Doors', quantity: 1, brand: null, categoryId: null, images: [], lineCount: 2,
      lines: [
        { no: 1, kind: 'PART', name: 'Door 01012345678', quantity: 2 },
        { no: 2, kind: 'SERVICE', name: 'Install', quantity: 1 },
      ],
      attachments: [{ url: '/api/v1/market/files/1-a.xlsx', name: 'boq.xlsx', size: 10, mime: 'x' }],
      offers: [
        {
          id: 'o1', minPrice: '230', options: [{ label: '', price: 230 }],
          lineItems: [{ line: 1, unitPrice: 100, quantity: 2, subtotal: 200 }, { line: 2, unitPrice: 50, quantity: 1, subtotal: 50 }],
          attachment: [{ url: '/api/v1/market/files/2-b.pdf', name: 'quote 0101.pdf', size: 5, mime: 'application/pdf' }],
        },
      ],
      dispatches: [],
    };
    const prisma = { partRequest: { findUnique: jest.fn(async () => row) }, marketDeal: { findUnique: jest.fn(async () => null) } } as any;
    const svc = new OpenMarketService(prisma, {} as any, {} as any, {} as any, {} as any, {} as any);
    const v: any = await svc.adminGet('r1');
    expect(v.lines.map((l: any) => l.name)).toEqual(['Door 01012345678', 'Install']);
    expect(v.attachments[0].name).toBe('boq.xlsx');
    expect(v.offers[0].lineItems.map((l: any) => l.unitPrice)).toEqual([100, 50]);
    expect(v.offers[0].linesSum).toBe(250);
    expect(v.offers[0].discount).toBe(20);
    expect(v.offers[0].coverage).toEqual({ priced: 2, of: 2, full: true });
    expect(v.offers[0].attachment.name).toBe('quote 0101.pdf');
  });
});
