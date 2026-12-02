import { chatIdFromE164, isE164, parsePhone, waLink } from './international-phone';

describe('parsePhone', () => {
  const e164 = (input: string, country?: string) => parsePhone(input, country)?.e164 ?? null;

  it('reads local numbers with the picked country', () => {
    expect(e164('01012345678', 'EG')).toBe('+201012345678');
    expect(e164('0512345678', 'SA')).toBe('+966512345678');
    expect(e164('0501234567', 'AE')).toBe('+971501234567');
    expect(e164('55123456', 'QA')).toBe('+97455123456');
  });

  it('reads international numbers whatever country is picked', () => {
    expect(e164('+966 51 234 5678', 'EG')).toBe('+966512345678');
    expect(e164('00201012345678', 'SA')).toBe('+201012345678');
    expect(e164('966512345678', 'EG')).toBe('+966512345678');
    expect(e164('+9647712345678')).toBe('+9647712345678');
  });

  it('accepts Arabic-Indic digits', () => {
    expect(e164('٠١٠١٢٣٤٥٦٧٨', 'EG')).toBe('+201012345678');
  });

  it('accepts non-Arab numbers in E.164 form (expatriates)', () => {
    expect(parsePhone('+4915112345678')).toEqual({ e164: '+4915112345678', countryCode: null, national: '4915112345678' });
  });

  it('refuses landlines of known countries and junk', () => {
    expect(e164('+2021234567')).toBeNull();
    expect(e164('123', 'EG')).toBeNull();
    expect(e164('0512345678', 'EG')).toBeNull();
    expect(parsePhone(undefined)).toBeNull();
  });

  it('builds chat ids and wa.me links', () => {
    expect(isE164('+201012345678')).toBe(true);
    expect(chatIdFromE164('+966512345678')).toBe('966512345678@c.us');
    expect(waLink('+966512345678')).toBe('https://wa.me/966512345678');
  });
});
