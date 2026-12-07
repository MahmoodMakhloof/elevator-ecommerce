import { FALLBACK_TEMPLATES, cleanTemplateParam, fallbackSpecOf, whatsappFallback } from './whatsapp-fallback';

describe('whatsapp fallback metadata', () => {
  it('round-trips a template spec through stored metadata', () => {
    const meta = { orderId: 'o1', ...whatsappFallback(FALLBACK_TEMPLATES.paymentDue, ['ORD-1', '1,500 ج.م', 3], 'o1') };
    expect(fallbackSpecOf(meta)).toEqual({ template: 'montra_payment_due', params: ['ORD-1', '1,500 ج.م', '3'], button: 'o1' });
  });

  it('keeps the linked-WhatsApp skip flag', () => {
    const meta = whatsappFallback(FALLBACK_TEMPLATES.orderUpdate, ['ORD-1', 'ملغي'], 'o1', { skipIfLinked: true });
    expect(fallbackSpecOf(meta)?.skipIfLinked).toBe(true);
  });

  it('cleans parameters the way Meta requires', () => {
    expect(cleanTemplateParam('a\nb\tc')).toBe('a b c');
    expect(cleanTemplateParam('')).toBe('—');
    expect(cleanTemplateParam('x'.repeat(300))).toHaveLength(200);
  });

  it('ignores missing or malformed specs', () => {
    expect(fallbackSpecOf(null)).toBeNull();
    expect(fallbackSpecOf({})).toBeNull();
    expect(fallbackSpecOf({ whatsappFallback: { template: 'Bad Name!' } })).toBeNull();
  });
});
