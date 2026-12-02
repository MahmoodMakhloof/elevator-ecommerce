import { toPublicRequestTeaser } from './public-request.view';

describe('public request teaser', () => {
  it('keeps only share-safe fields', () => {
    const t = toPublicRequestTeaser({
      id: 'r1',
      reference: 'PR-ABC123',
      status: 'OPEN',
      offersCount: 3,
      createdAt: new Date(),
      title: 'secret title',
      description: 'call me on 0100',
      images: ['https://x/y.jpg'],
      userId: 'u1',
      city: 'Menouf',
      category: { id: 'c', slug: 'doors', name: 'Doors', nameAr: 'أبواب' },
      country: { code: 'EG', nameAr: 'مصر', nameEn: 'Egypt' },
    });
    const json = JSON.stringify(t);
    for (const leak of ['secret title', '0100', 'y.jpg', 'u1', 'Menouf']) expect(json).not.toContain(leak);
    expect(t).toMatchObject({ reference: 'PR-ABC123', offersCount: 3, category: { slug: 'doors' } });
  });
});
