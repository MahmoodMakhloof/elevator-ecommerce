import { DEFAULT_MARKET_SETTINGS, marketTimings } from './market-phase';
import {
  CUSTOMER_WHATSAPP_BATCH_MS,
  MAX_OPTIONS,
  OFFER_DEFAULT_TTL_MS,
  REQUEST_TTL_MS,
  REVIEW_REQUEST_DELAY_MS,
  STALE_REQUEST_MS,
  TRADER_REMINDER_MS,
  WHATSAPP_FALLBACK_MS,
  cleanOptions,
  minPrice,
  offerValidUntil,
} from './open-market.util';

/**
 * The timing rules docs/OPEN_MARKET.md promises (WhatsApp fallback after
 * 20 min, one reminder after 3 h, customer WhatsApp at most every 30 min,
 * admin alert after 2 h, rating request after 3 days; quiet hours: see
 * common/quiet-hours.spec.ts) and the offer-option cleaning edge cases.
 */
describe('open-market timing', () => {
  it('the util constants are the defaults of the admin settings (no drift)', () => {
    const t = marketTimings(DEFAULT_MARKET_SETTINGS);
    expect(t.whatsappFallbackMs).toBe(WHATSAPP_FALLBACK_MS);
    expect(t.traderReminderMs).toBe(TRADER_REMINDER_MS);
    expect(t.customerWhatsappBatchMs).toBe(CUSTOMER_WHATSAPP_BATCH_MS);
    expect(t.staleAlertMs).toBe(STALE_REQUEST_MS);
    expect(t.requestTtlMs).toBe(REQUEST_TTL_MS);
    expect(t.reviewRequestDelayMs).toBe(REVIEW_REQUEST_DELAY_MS);
  });

  it('uses the intervals the market documentation promises', () => {
    expect(WHATSAPP_FALLBACK_MS).toBe(20 * 60_000);
    expect(TRADER_REMINDER_MS).toBe(3 * 3_600_000);
    expect(CUSTOMER_WHATSAPP_BATCH_MS).toBe(30 * 60_000);
    expect(STALE_REQUEST_MS).toBe(2 * 3_600_000);
    expect(REVIEW_REQUEST_DELAY_MS).toBe(3 * 24 * 3_600_000);
    expect(OFFER_DEFAULT_TTL_MS).toBe(24 * 3_600_000);
    expect(REQUEST_TTL_MS).toBeGreaterThan(OFFER_DEFAULT_TTL_MS);
  });

  describe('offer options', () => {
    it('keeps at most five options and caps labels at 80 characters', () => {
      const raw = Array.from({ length: 8 }, (_, i) => ({ label: 'x'.repeat(100), price: i + 1 }));
      const out = cleanOptions(raw);
      expect(out).toHaveLength(MAX_OPTIONS);
      expect(out[0].label).toHaveLength(80);
    });

    it('treats missing input and string prices sensibly', () => {
      expect(cleanOptions(undefined as any)).toEqual([]);
      expect(cleanOptions([{ price: '1500' as any }, { price: 'abc' as any }, { price: -5 }, null as any])).toEqual([{ label: '', price: 1500 }]);
    });

    it('rounds per currency: EGP 2, KWD 3, IQD 0 decimals', () => {
      expect(cleanOptions([{ price: 99.995 }], 2)[0].price).toBe(100);
      expect(cleanOptions([{ price: 1.2345 }], 3)[0].price).toBe(1.235);
      expect(cleanOptions([{ price: 250000.4 }], 0)[0].price).toBe(250000);
      // A price that rounds to zero in its currency is no price.
      expect(cleanOptions([{ price: 0.004 }], 2)).toEqual([]);
    });

    it('has no lowest price without options', () => {
      expect(minPrice([])).toBe(Number.POSITIVE_INFINITY);
    });

    it('treats an unparseable validity as the 24h default', () => {
      const now = at('2026-12-01T10:00:00Z');
      expect(offerValidUntil('not a date', now).getTime()).toBe(now.getTime() + OFFER_DEFAULT_TTL_MS);
      expect(offerValidUntil(now, now).getTime()).toBe(now.getTime() + OFFER_DEFAULT_TTL_MS);
    });

    function at(iso: string) {
      return new Date(iso);
    }
  });
});
