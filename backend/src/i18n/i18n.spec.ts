import { formatMoney, inReadingOrder, localeFromHeader, localizedName, normalizeLocale, t, whatsappLang } from './i18n';
import { ar } from './messages/ar';
import { en } from './messages/en';
import { NOUNS } from './messages/nouns';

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

  it('writes a count with its noun, by the grammar of the language', () => {
    const arabic = (count: number | string) => t('ar', 'services.newOffers.body', { title: 'س', count }).slice(4);
    expect([1, 2, 3, 10, 11, 99, 100, 102, 103].map(arabic)).toEqual([
      'عرض جديد',
      'عرضان جديدان',
      '3 عروض جديدة',
      '10 عروض جديدة',
      '11 عرضًا جديدًا',
      '99 عرضًا جديدًا',
      '100 عرض جديد',
      '102 عرض جديد',
      '103 عروض جديدة',
    ]);
    // Stored parameters are strings too («months: "12"»).
    expect(arabic('12')).toBe('12 عرضًا جديدًا');
    expect(t('en', 'services.newOffers.body', { title: 'Door', count: 1 })).toBe('Door — 1 new offer');
    expect(t('en', 'services.newOffers.body', { title: 'Door', count: 4 })).toBe('Door — 4 new offers');
    expect(t('ar', 'contracts.proposed.body', { reference: 'SC-1', elevators: 2, visits: 2, months: 12 })).toBe(
      'مصعدان، زيارتان شهريًا لمدة 12 شهرًا (SC-1). راجِع الشروط واقبل العقد أو ارفضه.',
    );
    expect(t('en', 'contracts.proposed.body', { reference: 'SC-1', elevators: 1, visits: 2, months: 12 })).toMatch(/^1 elevator, 2 visits a month for 12 months \(SC-1\)/);
    // Not filled yet: left as written, like any other placeholder.
    expect(t('ar', 'services.newOffers.body', { title: 'س' })).toBe('س — {count#newOffer}');
  });

  it('knows every noun its messages use, in each language', () => {
    for (const [lang, messages] of Object.entries({ ar, en })) {
      const used = Object.values(messages).flatMap((m) => Array.from(String(m).matchAll(/\{\w+#(\w+)\}/g), (x) => x[1]));
      expect(used.length).toBeGreaterThan(10);
      expect(used.filter((noun) => !NOUNS[lang][noun])).toEqual([]);
    }
    expect(Object.keys(NOUNS.en).sort()).toEqual(Object.keys(NOUNS.ar).sort());
  });

  it('keeps a line that starts with a Latin code in the reading order of the language', () => {
    expect(inReadingOrder('SC-FUDNEP — راجِع الشروط', 'ar')).toBe('\u200FSC-FUDNEP — راجِع الشروط');
    expect(inReadingOrder('«KONE» — عرض جديد', 'ar')).toBe('\u200F«KONE» — عرض جديد');
    expect(inReadingOrder('وصلك عرض (KONE)', 'ar')).toBe('وصلك عرض (KONE)');
    expect(inReadingOrder('SC-1 — review', 'en')).toBe('SC-1 — review');
  });

  it('formats money with the currency minor units', () => {
    expect(formatMoney(3900, 'EGP', 2, 'ar')).toBe('3,900 ج.م');
    expect(formatMoney(12.5, 'KWD', 3, 'ar-KW')).toBe('12.5 د.ك');
    expect(formatMoney(3900, 'EGP', 2, 'en')).toBe('3,900 EGP');
    // Already a label, or one text for readers in different languages.
    expect(formatMoney(3900, 'ج.م', 2, 'ar')).toBe('3,900 ج.م');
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
