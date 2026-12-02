import { CONTACT_HIDDEN_AR, containsContact, countDigits, looksLikePhone, maskContacts, maskText } from './contact-mask';

const H = CONTACT_HIDDEN_AR;
const mask = (s: string) => maskContacts(s).text;

describe('contact masking', () => {
  it('masks Egyptian and Gulf mobiles written in one block', () => {
    expect(mask('كلمني 01012345678 بعد العصر')).toBe(`كلمني ${H} بعد العصر`);
    expect(mask('my number 966551234567')).toBe(`my number ${H}`);
    expect(mask('+201012345678')).toBe(H);
    expect(mask('00966551234567')).toBe(H);
  });

  it('masks Arabic-Indic and Persian digits', () => {
    expect(mask('رقمي ٠١٠١٢٣٤٥٦٧٨')).toBe(`رقمي ${H}`);
    expect(mask('۰۵۵۱۲۳۴۵۶۷')).toBe(H);
    expect(countDigits('٠١٠١٢٣٤٥٦٧٨')).toBe(11);
  });

  it('masks numbers split with spaces, hyphens and brackets', () => {
    expect(mask('010 1234 5678')).toBe(H);
    expect(mask('(010) 1234-5678')).toBe(`(${H}`);
    expect(mask('0 1 0 1 2 3 4 5 6 7 8')).toBe(H);
    expect(mask('+966 55 123 4567')).toBe(H);
    expect(mask('٠١٠ ١٢٣٤ ٥٦٧٨')).toBe(H);
  });

  it('masks Gulf 8-digit numbers with an international prefix', () => {
    expect(mask('+965 9988 7766')).toBe(H);
    expect(mask('0096599887766')).toBe(H);
  });

  it('masks shorter numbers right after a contact word', () => {
    expect(mask('واتساب 99887766')).toBe(`واتساب ${H}`);
    expect(mask('call me 5512 3456')).toBe(`call me ${H}`);
  });

  it('masks WhatsApp/Telegram links, tel: links and e-mails', () => {
    expect(mask('https://wa.me/201012345678')).toBe(H);
    expect(mask('wa.me/201012345678?text=hi')).toBe(H);
    expect(mask('api.whatsapp.com/send?phone=2010')).toBe(H);
    expect(mask('t.me/montra_trader')).toBe(H);
    expect(mask('tel:+201012345678')).toBe(H);
    expect(mask('ahmed.trader@gmail.com')).toBe(H);
  });

  it('leaves prices, sizes, dates and part numbers alone', () => {
    for (const s of [
      'السعر 85000 جنيه',
      '12,500,000',
      '1.250.000',
      'مقاسات 800 900 1000',
      'رقم القطعة 59322140',
      'KM51006123',
      'KM713000G11',
      '12/05/2026',
      'ماكينة 10 حصان 1 م/ث',
    ]) {
      expect(maskContacts(s)).toEqual({ text: s, masked: false });
    }
  });

  it('looksLikePhone rules', () => {
    expect(looksLikePhone('123456789')).toBe(true);
    expect(looksLikePhone('5512 3456')).toBe(false);
    expect(looksLikePhone('5512 3456', 'jawwal ')).toBe(false);
    expect(looksLikePhone('5512 3456', 'جوال ')).toBe(true);
    expect(looksLikePhone('800 900 1000')).toBe(false);
  });

  it('uses the placeholder given and reports whether anything was masked', () => {
    expect(maskContacts('x 01012345678', '[hidden]')).toEqual({ text: 'x [hidden]', masked: true });
    expect(maskText(null)).toBeNull();
    expect(maskText('')).toBe('');
    expect(containsContact('ابعتلي على 01012345678')).toBe(true);
    expect(containsContact('سعر 85000')).toBe(false);
  });
});
