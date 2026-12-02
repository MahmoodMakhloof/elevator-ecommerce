import { formatMoney, localeFromHeader, localizedName, normalizeLocale, t, whatsappLang } from './i18n';

describe('i18n', () => {
  it('translates with parameters and falls back to Arabic', () => {
    expect(t('en', 'market.rate.title', { name: 'Nour' })).toBe('Did you buy from Nour?');
    expect(t('ar', 'market.rate.title', { name: 'نور' })).toBe('هل اشتريت من نور؟');
    expect(t('fr', 'market.newRequest.title')).toBe('طلب قطعة جديد');
  });

  it('normalises locales and reads Accept-Language', () => {
    expect(normalizeLocale('en-US')).toBe('en');
    expect(normalizeLocale(undefined)).toBe('ar');
    expect(localeFromHeader('fr-FR,en;q=0.8')).toBe('en');
    expect(localeFromHeader('de')).toBeNull();
    expect(whatsappLang('en')).toBe('en');
  });

  it('formats money with the currency minor units', () => {
    expect(formatMoney(85000, 'EGP', 2)).toBe('85,000 EGP');
    expect(formatMoney(12.3456, 'KWD', 3)).toBe('12.346 KWD');
    expect(formatMoney(1500000, 'IQD', 0)).toBe('1,500,000 IQD');
  });

  it('picks a localized name with translations first', () => {
    const row = { nameAr: 'مصر', nameEn: 'Egypt', translations: { fr: 'Égypte' } };
    expect(localizedName(row, 'ar')).toBe('مصر');
    expect(localizedName(row, 'en')).toBe('Egypt');
  });
});
