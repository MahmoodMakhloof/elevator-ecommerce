import {
  canAdminMove,
  hashAccessToken,
  newAccessToken,
  newQuoteReference,
  normaliseReference,
  quoteMessage,
  quoteTotals,
  whatsappDigits,
} from './quote-request.util';

describe('quote request utils', () => {
  it('draws readable references and unguessable tokens', () => {
    expect(newQuoteReference()).toMatch(/^QR-[A-HJ-NP-Z2-9]{6}$/);
    const a = newAccessToken();
    expect(a.length).toBeGreaterThanOrEqual(32);
    expect(a).not.toBe(newAccessToken());
    expect(hashAccessToken(a)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashAccessToken(a)).toBe(hashAccessToken(a));
  });

  it('normalises references as people type them', () => {
    expect(normaliseReference('qr-ab12cd')).toBe('QR-AB12CD');
    expect(normaliseReference(' QR AB12CD ')).toBe('QR-AB12CD');
    expect(normaliseReference('ab12cd')).toBe('QR-AB12CD');
  });

  it('only lets the team move a request forward or cancel it', () => {
    expect(canAdminMove('QUOTED', 'ACCEPTED')).toBe(true);
    expect(canAdminMove('ACCEPTED', 'PREPARING')).toBe(true);
    expect(canAdminMove('PREPARING', 'SHIPPED')).toBe(true);
    expect(canAdminMove('SHIPPED', 'DELIVERED')).toBe(true);
    expect(canAdminMove('NEW', 'ACCEPTED')).toBe(false);
    expect(canAdminMove('NEW', 'SHIPPED')).toBe(false);
    expect(canAdminMove('SHIPPED', 'CANCELLED')).toBe(false);
    expect(canAdminMove('DELIVERED', 'CANCELLED')).toBe(false);
    expect(canAdminMove('CANCELLED', 'PREPARING')).toBe(false);
  });

  it('totals in exact cents and reports markup over known cost', () => {
    const t = quoteTotals(
      [
        { quantity: 3, unitPrice: 0.1, unitCost: 0.05 },
        { quantity: 1, unitPrice: 1000, unitCost: null },
      ],
      150.25,
    );
    expect(t.subtotal).toBe(1000.3);
    expect(t.total).toBe(1150.55);
    expect(t.complete).toBe(true);
    expect(t.cost).toBe(0.15);
    expect(t.marginPercent).toBeCloseTo(100);
  });

  it('flags an incomplete quote and no margin without costs', () => {
    const t = quoteTotals([{ quantity: 2, unitPrice: null, unitCost: null }], null);
    expect(t).toMatchObject({ complete: false, subtotal: 0, total: 0, cost: null, marginPercent: null });
    expect(quoteTotals([], 0).complete).toBe(false);
  });

  it('writes the quote as a WhatsApp message with the link', () => {
    const text = quoteMessage({
      contactName: 'محمود علي',
      reference: 'QR-AB12CD',
      lines: [{ name: 'كارت كنترول', quantity: 2, unitPrice: 1250.5 }],
      shippingFee: 0,
      total: 2501,
      deliveryDays: 3,
      validUntil: new Date('2026-10-20T10:00:00Z'),
      customerNote: null,
      link: 'https://montralift.com/quote/track?ref=QR-AB12CD',
    });
    expect(text).toContain('أهلاً محمود');
    expect(text).toContain('QR-AB12CD');
    expect(text).toContain('كارت كنترول × 2 = 2,501 ج.م');
    expect(text).toContain('الشحن: مجاني');
    expect(text).toContain('التوصيل خلال 3 يوم');
    expect(text).toContain('https://montralift.com/quote/track?ref=QR-AB12CD');
  });

  it('turns a local mobile into wa.me digits', () => {
    expect(whatsappDigits('01012345678')).toBe('201012345678');
  });
});
