import {
  REVIEW_REQUEST_DELAY_MS,
  buildPublicSummary,
  egyptPhoneToWhatsAppDigits,
  governorateOf,
  publicReviewerName,
  reviewRequestDecision,
  reviewRequestDueAt,
  reviewRequestEmailHtml,
  reviewRequestTexts,
} from './review-request.util';

describe('review-request.util', () => {
  it('is due 48h after delivery', () => {
    const d = new Date('2026-09-20T10:00:00Z');
    expect(reviewRequestDueAt(d).getTime() - d.getTime()).toBe(REVIEW_REQUEST_DELAY_MS);
    expect(REVIEW_REQUEST_DELAY_MS).toBe(48 * 3_600_000);
  });

  describe('reviewRequestDecision', () => {
    const ok = { orderStatus: 'DELIVERED', alreadyReviewed: false, userActive: true, userAnonymized: false };
    it('sends for a delivered, unreviewed order of an active customer', () => {
      expect(reviewRequestDecision(ok).send).toBe(true);
    });
    it.each([
      [{ ...ok, orderStatus: 'CANCELLED' }],
      [{ ...ok, alreadyReviewed: true }],
      [{ ...ok, userActive: false }],
      [{ ...ok, userAnonymized: true }],
    ])('skips %o', (input) => {
      const d = reviewRequestDecision(input);
      expect(d.send).toBe(false);
      expect(d.reason).toBeTruthy();
    });
  });

  it.each([
    ['01012345678', '201012345678'],
    ['+20 101 234 5678', '201012345678'],
    ['00201012345678', '201012345678'],
    ['201012345678', '201012345678'],
    ['0223456789', null], // landline
    ['12345', null],
    ['', null],
    [null, null],
  ])('egyptPhoneToWhatsAppDigits(%p) = %p', (input, out) => {
    expect(egyptPhoneToWhatsAppDigits(input as any)).toBe(out);
  });

  it('builds Arabic texts carrying the review link', () => {
    const t = reviewRequestTexts({ orderNumber: 'ORD-1', firstName: 'محمود', link: 'https://montralift.com/orders/o1/review' });
    expect(t.whatsapp).toContain('https://montralift.com/orders/o1/review');
    expect(t.whatsapp).toContain('ORD-1');
    expect(t.whatsapp).toContain('محمود');
    expect(t.message).toContain('ORD-1');
  });

  it('escapes the customer name in the email', () => {
    const html = reviewRequestEmailHtml({ orderNumber: 'ORD-1', firstName: '<b>x</b>', link: 'https://x/y' });
    expect(html).not.toContain('<b>x</b>');
    expect(html).toContain('&lt;b&gt;');
  });

  describe('publicReviewerName', () => {
    it('shows first name + initial', () => {
      expect(publicReviewerName('محمود مخلوف')).toBe('محمود م.');
      expect(publicReviewerName('Ahmed')).toBe('Ahmed');
    });
    it('falls back for anonymized, blank, email- or phone-like names', () => {
      expect(publicReviewerName('محمود مخلوف', true)).toBe('عميل مونترا');
      expect(publicReviewerName('')).toBe('عميل مونترا');
      expect(publicReviewerName('a@b.com')).toBe('عميل مونترا');
      expect(publicReviewerName('01012345678')).toBe('عميل مونترا');
    });
  });

  it('reads a sane governorate only', () => {
    expect(governorateOf({ governorate: ' الجيزة ' })).toBe('الجيزة');
    expect(governorateOf({ governorate: 5 })).toBeNull();
    expect(governorateOf(null)).toBeNull();
    expect(governorateOf({ governorate: 'x'.repeat(41) })).toBeNull();
  });

  describe('buildPublicSummary', () => {
    const row = (orderId: string | null, rating: number, comment: string | null, iso: string) => ({
      orderId,
      rating,
      comment,
      createdAt: new Date(iso),
      userName: 'سارة أحمد',
      userAnonymized: false,
      shippingAddress: { governorate: 'القاهرة', street: 'secret street', phone: '01000000000' },
    });

    it('collapses fanned-out rows to one per order before averaging', () => {
      const s = buildPublicSummary([
        row('o1', 5, 'ممتاز', '2026-09-03T00:00:00Z'),
        row('o1', 5, 'ممتاز', '2026-09-03T00:00:00Z'),
        row('o1', 5, 'ممتاز', '2026-09-03T00:00:00Z'),
        row('o2', 3, null, '2026-09-02T00:00:00Z'),
        row('o3', 4, '  ', '2026-09-01T00:00:00Z'),
        row(null, 1, 'item review', '2026-09-01T00:00:00Z'),
      ]);
      expect(s.count).toBe(3);
      expect(s.average).toBe(4);
      expect(s.recent).toHaveLength(1);
      expect(s.recent[0]).toEqual({
        rating: 5,
        comment: 'ممتاز',
        name: 'سارة أ.',
        governorate: 'القاهرة',
        date: '2026-09-03T00:00:00.000Z',
      });
    });

    it('never leaks address details or ids', () => {
      const s = buildPublicSummary([row('o1', 5, 'حلو', '2026-09-03T00:00:00Z')]);
      const json = JSON.stringify(s);
      expect(json).not.toContain('secret street');
      expect(json).not.toContain('01000000000');
      expect(json).not.toContain('o1');
    });

    it('is zero for no reviews', () => {
      expect(buildPublicSummary([])).toEqual({ average: 0, count: 0, recent: [] });
    });

    it('caps the recent list', () => {
      const rows = Array.from({ length: 10 }, (_, i) => row(`o${i}`, 5, 'تمام', '2026-09-03T00:00:00Z'));
      expect(buildPublicSummary(rows, 4).recent).toHaveLength(4);
    });
  });
});
