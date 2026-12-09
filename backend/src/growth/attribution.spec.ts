import { channelOf, firstWhatsAppTag, looksLikePii, parseWhatsAppTag, sanitizeAttribution } from './attribution';

const now = new Date('2026-12-09T10:00:00Z');
const days = (n: number) => new Date(now.getTime() - n * 86_400_000).toISOString();

describe('sanitizeAttribution', () => {
  it('returns null for nothing or only a landing path', () => {
    expect(sanitizeAttribution(null, { now })).toBeNull();
    expect(sanitizeAttribution({ landingPath: '/l/request' }, { now })).toBeNull();
  });

  it('keeps UTM fields and classifies paid traffic as ADS', () => {
    const a = sanitizeAttribution({ utmSource: 'facebook', utmMedium: 'cpc', utmCampaign: 'elevator_parts', landingPath: 'https://x.com/l/request?utm_source=a' }, { now })!;
    expect(a.channel).toBe('ADS');
    expect(a.utmCampaign).toBe('elevator_parts');
    expect(a.landingPath).toBe('/l/request');
  });

  it('drops values that look like a phone number or e-mail (no PII in UTM)', () => {
    const a = sanitizeAttribution({ utmSource: 'fb', utmCampaign: 'call-01001234567', utmContent: 'a@b.com' }, { now })!;
    expect(a.utmCampaign).toBeNull();
    expect(a.utmContent).toBeNull();
    expect(looksLikePii('spring_sale')).toBe(false);
  });

  it('precedence: QR > referral > ads > seo > whatsapp > other > direct', () => {
    const all = { qrCode: 'ABCD2345', refCode: 'FRIEND1', fbclid: 'abcdef123', utmSource: 'x' };
    expect(channelOf({ ...blank(), ...all })).toBe('QR');
    expect(channelOf({ ...blank(), refCode: 'FRIEND1', fbclid: 'abcdef123' })).toBe('REFERRAL');
    expect(channelOf({ ...blank(), fbclid: 'abcdef123', utmMedium: 'organic' })).toBe('ADS');
    expect(channelOf({ ...blank(), utmSource: 'google' })).toBe('SEO');
    expect(channelOf({ ...blank(), utmSource: 'whatsapp' })).toBe('WHATSAPP');
    expect(channelOf({ ...blank(), utmSource: 'newsletter' })).toBe('OTHER');
    expect(channelOf(blank())).toBe('DIRECT');
  });

  it('a call logged by an admin is the PHONE channel (after QR/ref/ads/seo, before other)', () => {
    expect(channelOf(blank(), 'PHONE')).toBe('PHONE');
    expect(channelOf({ ...blank(), utmCampaign: 'spring' }, 'PHONE')).toBe('PHONE');
    expect(channelOf({ ...blank(), qrCode: 'ABCD2345' }, 'PHONE')).toBe('QR');
    expect(channelOf({ ...blank(), fbclid: 'abcdef123' }, 'PHONE')).toBe('ADS');
    expect(channelOf({ ...blank(), utmSource: 'whatsapp' }, 'PHONE')).toBe('WHATSAPP');
  });

  it('ignores a first touch older than the window, accepts one inside it', () => {
    expect(sanitizeAttribution({ utmSource: 'fb', capturedAt: days(40) }, { now, windowDays: 30 })).toBeNull();
    expect(sanitizeAttribution({ utmSource: 'fb', capturedAt: days(10) }, { now, windowDays: 30 })).not.toBeNull();
  });

  it('rejects malformed codes and click ids', () => {
    expect(sanitizeAttribution({ qrCode: 'bad code!', fbclid: 'x' }, { now })).toBeNull();
  });
});

describe('WhatsApp tags', () => {
  it('parses QR, referral and campaign tags', () => {
    expect(parseWhatsAppTag('عايز قطعة #QR-ABCD2345')).toEqual({ qrCode: 'ABCD2345' });
    expect(parseWhatsAppTag('hi #REF-AB12CD')).toEqual({ refCode: 'AB12CD' });
    expect(parseWhatsAppTag('hi #C-spring_sale')).toEqual({ utmSource: 'whatsapp', utmMedium: 'chat', utmCampaign: 'spring_sale' });
    expect(parseWhatsAppTag('no tags here')).toBeNull();
  });
  it('the earliest tagged message wins', () => {
    expect(firstWhatsAppTag([{ body: 'hello' }, { body: '#QR-AAAA1111' }, { body: '#QR-BBBB2222' }])).toEqual({ qrCode: 'AAAA1111' });
  });
});

function blank() {
  return { qrCode: null, refCode: null, fbclid: null, gclid: null, utmSource: null, utmMedium: null, utmCampaign: null, utmContent: null, utmTerm: null };
}
