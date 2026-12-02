import { firstName, toPublicTraderView } from './public-trader.view';

describe('public trader view', () => {
  const trader = {
    id: 't1',
    companySlug: 'nour-lifts',
    companyName: 'Nour Lifts',
    logo: null,
    description: 'Parts',
    descriptionAr: 'قطع',
    countryCode: 'EG',
    rating: 4.5,
    ratingCount: 12,
    isVerified: true,
    createdAt: new Date('2026-01-01'),
    // Fields a careless mapper would leak:
    phone: '+201000000000',
    address: '12 Street',
    taxId: 'X',
    commercialRecord: 'Y',
    countryRef: { code: 'EG', nameAr: 'مصر', nameEn: 'Egypt' },
    interestCategories: [
      { category: { id: 'c1', slug: 'doors', name: 'Doors', nameAr: 'أبواب', isActive: true } },
      { category: { id: 'c2', slug: 'old', name: 'Old', nameAr: null, isActive: false } },
    ],
  };

  it('exposes only the whitelisted fields', () => {
    const v = toPublicTraderView(trader, [
      { rating: 5, comment: 'ممتاز', createdAt: new Date(), user: { name: 'Ahmed Ali Hassan', phone: '+20' } },
    ]);
    const json = JSON.stringify(v);
    expect(json).not.toContain('+201000000000');
    expect(json).not.toContain('12 Street');
    expect(json).not.toContain('Hassan');
    expect(v.categories.map((c) => c.slug)).toEqual(['doors']);
    expect(v.reviews[0].author).toBe('Ahmed');
    expect(v.country?.nameEn).toBe('Egypt');
  });

  it('takes the first name only', () => {
    expect(firstName('  منى   سالم ')).toBe('منى');
    expect(firstName('')).toBeNull();
    expect(firstName(null)).toBeNull();
  });
});
