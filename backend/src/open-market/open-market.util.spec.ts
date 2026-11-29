import {
  OFFER_DEFAULT_TTL_MS,
  OFFER_MAX_TTL_MS,
  chatIdFor,
  cleanOptions,
  displayPhone,
  minPrice,
  newRequestReference,
  offerValidUntil,
} from './open-market.util';
import { isExpoPushToken } from './push.service';

describe('open-market util', () => {
  const NOW = new Date('2026-12-01T10:00:00Z');

  it('makes PR-XXXXXX references from unambiguous characters', () => {
    for (let i = 0; i < 50; i++) expect(newRequestReference()).toMatch(/^PR-[A-HJ-NP-Z2-9]{6}$/);
  });

  it('cleans offer options and finds the lowest price', () => {
    const opts = cleanOptions([
      { label: '  سرعة واحدة ', price: 85000 },
      { label: 'سرعتين', price: 99999.999 },
      { label: 'بالتركيب', price: 0 },
      { label: 'x', price: Number.NaN },
    ]);
    expect(opts).toEqual([
      { label: 'سرعة واحدة', price: 85000 },
      { label: 'سرعتين', price: 100000 },
    ]);
    expect(minPrice(opts)).toBe(85000);
  });

  it('clamps offer validity to (now, now + 7 days], defaulting to 24h', () => {
    expect(offerValidUntil(undefined, NOW).getTime()).toBe(NOW.getTime() + OFFER_DEFAULT_TTL_MS);
    expect(offerValidUntil('2020-01-01T00:00:00Z', NOW).getTime()).toBe(NOW.getTime() + OFFER_DEFAULT_TTL_MS);
    expect(offerValidUntil('2030-01-01T00:00:00Z', NOW).getTime()).toBe(NOW.getTime() + OFFER_MAX_TTL_MS);
    const in2d = new Date(NOW.getTime() + 2 * 86_400_000);
    expect(offerValidUntil(in2d.toISOString(), NOW)).toEqual(in2d);
  });

  it('builds a WhatsApp chat id from whichever phone field is usable', () => {
    expect(chatIdFor(null, '01012345678')).toBe('201012345678@c.us');
    expect(chatIdFor('201112223333')).toBe('201112223333@c.us');
    expect(chatIdFor('+20 100 123 4567')).toBe('201001234567@c.us');
    expect(chatIdFor('not a phone', undefined)).toBeNull();
  });

  it('formats a dialable local number', () => {
    expect(displayPhone('201012345678')).toBe('01012345678');
    expect(displayPhone(null, '١٠١٢٣٤٥٦٧٨')).toBe('01012345678');
    expect(displayPhone('123')).toBeNull();
  });

  it('accepts only Expo push tokens', () => {
    expect(isExpoPushToken('ExponentPushToken[abc_DEF-123]')).toBe(true);
    expect(isExpoPushToken('https://evil.example')).toBe(false);
  });
});
