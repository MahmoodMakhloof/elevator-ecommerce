import { ChatToolsService } from './chat-tools.service';
import { createMockPrisma } from '../../../test/helpers/prisma.mock';

describe('ChatToolsService', () => {
  let prisma: ReturnType<typeof createMockPrisma>;
  let pricing: { getItemPrice: jest.Mock };
  let companyCard: { getCompanyInfo: jest.Mock };
  let service: ChatToolsService;

  beforeEach(() => {
    prisma = createMockPrisma(['item', 'category']);
    pricing = { getItemPrice: jest.fn() };
    companyCard = { getCompanyInfo: jest.fn().mockResolvedValue({ topic: 'contact', text: 'التواصل' }) };
    service = new ChatToolsService(prisma as any, pricing as any, companyCard as any);
  });

  describe('searchParts', () => {
    it('searches name/nameAr/description and returns priced, in-stock-aware parts', async () => {
      prisma.item.findMany.mockResolvedValue([
        { id: 'i1', name: 'Door Sensor', nameAr: 'حساس باب', images: ['/img/a.png'], category: { nameAr: 'أبواب' } },
      ]);
      pricing.getItemPrice.mockResolvedValue({
        finalPrice: 1200,
        selectedSupplierId: 'tp1',
        stockAvailability: { totalStock: 4, lowestLeadTime: 3 },
      });

      const result = await service.searchParts({ query: 'حساس باب' });

      expect(prisma.item.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            OR: [
              { name: { contains: 'حساس باب' } },
              { nameAr: { contains: 'حساس باب' } },
              { description: { contains: 'حساس باب' } },
              { descriptionAr: { contains: 'حساس باب' } },
            ],
          }),
          take: 5,
        }),
      );
      expect(result).toEqual([
        {
          itemId: 'i1',
          name: 'Door Sensor',
          nameAr: 'حساس باب',
          price: 1200,
          inStock: true,
          image: '/img/a.png',
          category: 'أبواب',
          slug: null,
        },
      ]);
    });

    it('carries the Arabic SEO slug so off-site channels can link the product page', async () => {
      prisma.item.findMany.mockResolvedValue([
        { id: 'i2', slug: 'حساس-باب', name: 'Door Sensor', nameAr: 'حساس باب', images: [], category: null },
      ]);
      pricing.getItemPrice.mockResolvedValue({ finalPrice: 10, stockAvailability: { totalStock: 1, lowestLeadTime: 1 } });
      const [part] = await service.searchParts({ query: 'حساس' });
      expect(part.slug).toBe('حساس-باب');
    });

    it('filters by category name when provided', async () => {
      prisma.item.findMany.mockResolvedValue([]);
      await service.searchParts({ query: 'موتور', category: 'محركات' });
      expect(prisma.item.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ category: { nameAr: { contains: 'محركات' } } }),
        }),
      );
    });

    it('marks parts with zero stock as out of stock', async () => {
      prisma.item.findMany.mockResolvedValue([
        { id: 'i2', name: 'X', nameAr: 'إكس', images: [], category: { nameAr: 'كابلات' } },
      ]);
      pricing.getItemPrice.mockResolvedValue({
        finalPrice: 0,
        selectedSupplierId: undefined,
        stockAvailability: { totalStock: 0, lowestLeadTime: 999 },
      });
      const [part] = await service.searchParts({ query: 'X' });
      expect(part.inStock).toBe(false);
      expect(part.image).toBeNull();
    });
  });

  describe('with the catalogue search', () => {
    const catalog = { search: jest.fn() };
    beforeEach(() => {
      catalog.search.mockReset();
      pricing.getItemPrice.mockResolvedValue({ finalPrice: 0, stockAvailability: { totalStock: 0 } });
      prisma.item.findMany.mockResolvedValue([
        { id: 'b', name: 'B', nameAr: 'ب', images: [], category: null },
        { id: 'a', name: 'A', nameAr: 'أ', images: [], category: null },
      ]);
      service = new ChatToolsService(prisma as any, pricing as any, companyCard as any, catalog as any);
    });

    it('a match of one word only is marked as near', async () => {
      catalog.search.mockImplementation(async (q: string) => ({ ids: q === 'مروحة' ? ['a', 'b'] : [] }));
      const near = await service.searchParts({ query: 'مروحة شفط 380 فولت' });
      expect(near.map((p) => [p.itemId, p.loose])).toEqual([['a', true], ['b', true]]);

      catalog.search.mockResolvedValue({ ids: ['a', 'b'] });
      expect((await service.searchParts({ query: 'مروحة كابينة' })).every((p) => p.loose === undefined)).toBe(true);
    });

    it('partsNamed asks for names only, whole phrase, without falling back to one word', async () => {
      catalog.search.mockResolvedValue({ ids: [] });
      expect(await service.partsNamed('مروحة شفط 380 فولت')).toEqual([]);
      expect(catalog.search.mock.calls.every(([q, o]) => q !== 'مروحة' && o.named === true)).toBe(true);

      catalog.search.mockResolvedValue({ ids: ['a', 'b'] });
      expect((await service.partsNamed('كالون باب')).map((p) => p.itemId)).toEqual(['a', 'b']);
    });
  });

  it('partAt finds the product of an address by its id or slug, and nothing the store hides', async () => {
    pricing.getItemPrice.mockResolvedValue({ finalPrice: 0, stockAvailability: { totalStock: 0, lowestLeadTime: 999 } });
    prisma.item.findFirst.mockResolvedValueOnce({ id: 'i1', slug: 'كالون-باب', name: 'Door lock', nameAr: 'كالون باب', images: ['/a.webp'], category: { nameAr: 'كوالين' } });
    expect(await service.partAt('كالون-باب')).toEqual({ itemId: 'i1', name: 'Door lock', nameAr: 'كالون باب', price: 0, inStock: false, image: '/a.webp', category: 'كوالين', slug: 'كالون-باب' });
    expect(prisma.item.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { isActive: true, OR: [{ id: 'كالون-باب' }, { slug: 'كالون-باب' }] } }));
    prisma.item.findFirst.mockResolvedValueOnce(null);
    expect(await service.partAt('nothing')).toBeNull();
  });

  describe('getPartDetails', () => {
    it('returns the part with priced suppliers, or null when missing', async () => {
      prisma.item.findFirst.mockResolvedValue({
        id: 'i1', name: 'Door Sensor', nameAr: 'حساس باب', description: 'IR sensor',
        descriptionAr: 'حساس أشعة', brand: 'Selcom', images: ['/img/a.png'],
        category: { nameAr: 'أبواب' },
      });
      pricing.getItemPrice.mockResolvedValue({
        finalPrice: 1200, selectedSupplierId: 'tp1',
        stockAvailability: { totalStock: 4, lowestLeadTime: 3 },
      });

      const details = await service.getPartDetails({ itemId: 'i1' });
      expect(details).toMatchObject({
        itemId: 'i1', name: 'Door Sensor', nameAr: 'حساس باب',
        brand: 'Selcom', price: 1200, inStock: true, leadTimeDays: 3, category: 'أبواب',
      });

      prisma.item.findFirst.mockResolvedValue(null);
      expect(await service.getPartDetails({ itemId: 'missing' })).toBeNull();
    });
  });

  describe('listCategories', () => {
    it('returns category Arabic names', async () => {
      prisma.category.findMany.mockResolvedValue([{ nameAr: 'محركات' }, { nameAr: 'أبواب' }]);
      expect(await service.listCategories()).toEqual(['محركات', 'أبواب']);
    });
  });

  describe('addToCart', () => {
    it('returns an add_to_cart action for an in-stock item', async () => {
      prisma.item.findFirst.mockResolvedValue({ id: 'i1', name: 'Door Sensor', nameAr: 'حساس باب' });
      pricing.getItemPrice.mockResolvedValue({
        finalPrice: 1200, selectedSupplierId: 'tp1',
        stockAvailability: { totalStock: 4, lowestLeadTime: 3 },
      });

      expect(await service.addToCart({ itemId: 'i1', quantity: 2 })).toEqual({
        ok: true,
        action: { type: 'add_to_cart', itemId: 'i1', price: 1200, quantity: 2 },
        message: 'حساس باب متوفر — جاهز للإضافة للسلة.',
      });
    });

    it('refuses when the item is missing', async () => {
      prisma.item.findFirst.mockResolvedValue(null);
      const res = await service.addToCart({ itemId: 'missing', quantity: 1 });
      expect(res.ok).toBe(false);
      expect(res.action).toBeUndefined();
    });

    it('refuses a priced part that is out of stock', async () => {
      prisma.item.findFirst.mockResolvedValue({ id: 'i2', name: 'X', nameAr: 'إكس' });
      pricing.getItemPrice.mockResolvedValue({
        finalPrice: 900, selectedSupplierId: undefined,
        stockAvailability: { totalStock: 0, lowestLeadTime: 999 },
      });
      const res = await service.addToCart({ itemId: 'i2', quantity: 1 });
      expect(res.ok).toBe(false);
    });

    it('a part sold by quotes joins the cart as a quote line', async () => {
      prisma.item.findFirst.mockResolvedValue({ id: 'i2', name: 'X', nameAr: 'إكس' });
      pricing.getItemPrice.mockResolvedValue({
        finalPrice: 0, selectedSupplierId: undefined,
        stockAvailability: { totalStock: 0, lowestLeadTime: 999 },
      });
      const res = await service.addToCart({ itemId: 'i2', quantity: 3 });
      expect(res).toMatchObject({ ok: true, action: { type: 'add_to_cart', itemId: 'i2', price: 0, quantity: 3 } });
      expect(res.message).toContain('اطلب عروض أسعار');
    });

    it('defaults quantity to 1 when not provided', async () => {
      prisma.item.findFirst.mockResolvedValue({ id: 'i1', name: 'D', nameAr: 'د' });
      pricing.getItemPrice.mockResolvedValue({
        finalPrice: 500, selectedSupplierId: 'tp1',
        stockAvailability: { totalStock: 1, lowestLeadTime: 2 },
      });
      const res = await service.addToCart({ itemId: 'i1' });
      expect(res.action?.quantity).toBe(1);
    });
  });

  describe('getMaintenanceGuide', () => {
    it('returns passenger-first entrapment advice with the reviewed sources', () => {
      const guide = service.getMaintenanceGuide({ slug: 'المصعد-يقف-بين-الأدوار' });
      expect(guide?.ownerActions.join(' ')).toContain('دون محاولة خروج ذاتي');
      expect(guide?.steps[0].body?.join(' ')).toContain('ابدأ بالتواصل مع الركاب');
      expect(guide?.sources.length).toBeGreaterThan(0);
    });
    it('returns full guide entry by slug', () => {
      const res = service.getMaintenanceGuide({ slug: 'الأوفرلود' });
      expect(res).toBeTruthy();
      expect(res?.titleAr).toContain('الأوفرلود');
      expect(res?.symptoms.length).toBeGreaterThan(0);
      expect(res?.safety.length).toBeGreaterThan(0);
    });
    it('returns null for unknown slug', () => {
      expect(service.getMaintenanceGuide({ slug: 'لا-يوجد' })).toBeNull();
    });
  });

  describe('getCompanyInfo', () => {
    it('delegates to the company card service', async () => {
      expect(await service.getCompanyInfo({ topic: 'contact' })).toEqual({ topic: 'contact', text: 'التواصل' });
      expect(companyCard.getCompanyInfo).toHaveBeenCalledWith({ topic: 'contact' });
    });

    it('returns an Arabic error instead of rejecting when settings/DB fail', async () => {
      companyCard.getCompanyInfo.mockRejectedValue(new Error('db down'));
      await expect(service.getCompanyInfo({ topic: 'payment' })).resolves.toEqual({
        error: 'مش قادر أجيب البيانات دلوقتي، كلّم الدعم',
      });
    });
  });

  describe('getPartKnowledge', () => {
    it('returns the entry with its Arabic category and linked guides', () => {
      const res: any = service.getPartKnowledge({ type: 'كالون' });
      expect(res.key).toBe('landing-door-lock');
      expect(res.category).toBe('الأبواب');
      expect(res.guides).toEqual(
        expect.arrayContaining([expect.objectContaining({ slug: 'أقفال-الأبواب', url: '/guides/أقفال-الأبواب' })]),
      );
      expect(res.guides[0].titleAr).toEqual(expect.any(String));
    });

    it('accepts the key the prompt index shows', () => {
      expect((service.getPartKnowledge({ type: 'overload-relay' }) as any).nameAr).toBe('الأوفرلود');
    });

    it('answers an unknown type with an error, not a guess', () => {
      expect(service.getPartKnowledge({ type: 'غسالة' })).toEqual({
        error: 'نوع القطعة ده مش في الموسوعة — اختار key من فهرس الموسوعة.',
      });
      expect(service.getPartKnowledge(undefined as any)).toHaveProperty('error');
    });
  });
});
