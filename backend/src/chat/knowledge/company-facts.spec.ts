import {
  CARD_MAX_CHARS,
  COMPANY_INFO_TOPICS,
  CompanyFacts,
  DEFAULT_SITE_URL,
  isCompanyInfoTopic,
  normalizeSiteUrl,
  renderCompanyCard,
  renderCompanyInfo,
  resolveShippingRanges,
} from './company-facts';

const LINK = 'https://ipn.eg/S/montra/instapay/AbC123';

const FACTS: CompanyFacts = {
  name: 'Montra',
  siteUrl: 'https://montralift.com',
  phone: '+201016180477',
  phoneSecondary: '',
  whatsapp: '201016180477',
  email: 'info@montralift.com',
  supportEmail: '',
  businessHours: 'السبت - الخميس، 9 ص إلى 6 م',
  address: 'القاهرة، مصر',
  emergencyPhone: '+201016180477',
  managedServices: false,
  returnWindowDays: 14,
  vatPercent: 14,
  serviceFees: { NEW_INSTALLATION: 1500, REPAIR: 500, MAINTENANCE_CONTRACT: 750, MODERNIZATION: 1000 },
  serviceDepositPercent: 30,
  cabinDepositPercent: 0.4,
  orderHoldHours: 72,
  payment: {
    depositEnabled: true,
    depositPercent: 0.25,
    instapayLink: LINK,
    bank: {
      bankName: 'بنك مصر',
      accountName: 'Montra',
      accountNumber: '1234567890',
      iban: 'EG000000000000000000000000000',
      instapay: 'montra@instapay',
      instapayLink: LINK,
      notes: 'اكتب رقم الطلب في الملاحظات',
      isConfigured: true,
    } as any,
  },
  shippingRanges: { SMALL: [100, 200], MEDIUM: [500, 1000], LARGE: [1500, 3000], VERY_LARGE: [3500, 5000] },
};

const noDeposit: CompanyFacts = { ...FACTS, payment: { ...FACTS.payment, depositEnabled: false, depositPercent: 0 } };
const blank: CompanyFacts = {
  ...FACTS,
  phone: '',
  whatsapp: '',
  email: '',
  businessHours: '',
  address: '',
  emergencyPhone: '',
  orderHoldHours: 0,
  cabinDepositPercent: 0,
  payment: { depositEnabled: false, depositPercent: 0, bank: null, instapayLink: null },
};

describe('normalizeSiteUrl', () => {
  it('adds https, drops paths and trailing slashes, falls back on junk', () => {
    expect(normalizeSiteUrl('montralift.com')).toBe('https://montralift.com');
    expect(normalizeSiteUrl('https://montralift.com/ar/')).toBe('https://montralift.com');
    expect(normalizeSiteUrl('')).toBe(DEFAULT_SITE_URL);
    expect(normalizeSiteUrl(undefined)).toBe(DEFAULT_SITE_URL);
    expect(normalizeSiteUrl('javascript:alert(1)')).toBe(DEFAULT_SITE_URL);
  });
});

describe('resolveShippingRanges', () => {
  it('uses configured defaults when valid and the built-in ranges otherwise', () => {
    expect(resolveShippingRanges(null).SMALL).toEqual([100, 200]);
    expect(resolveShippingRanges({ defaults: { SMALL: [120, 250], MEDIUM: [900, 100] } })).toMatchObject({
      SMALL: [120, 250],
      MEDIUM: [500, 1000],
    });
    expect(resolveShippingRanges('garbage').LARGE).toEqual([1500, 3000]);
  });
});

describe('renderCompanyCard', () => {
  it('carries the live facts in a compact card', () => {
    const card = renderCompanyCard(FACTS);
    expect(card.startsWith('## بطاقة Montra')).toBe(true);
    expect(card).not.toContain('مفيش دفع عند الاستلام');
    for (const needle of [
      'https://montralift.com',
      '+201016180477',
      'info@montralift.com',
      'كل طلب لازم يتدفع مقدماً',
      'عربون 25%',
      'الباقي كاش عند الاستلام',
      LINK,
      '14 يوم',
      'ضريبة القيمة المضافة 14%',
      'https://montralift.com/technicians/request',
      'https://montralift.com/studio',
      'https://montralift.com/projects/new',
      'get_company_info',
    ]) {
      expect(card).toContain(needle);
    }
    expect(card.length).toBeLessThanOrEqual(CARD_MAX_CHARS);
  });

  it('says FULL only, and never "عربون", when deposits are off', () => {
    const card = renderCompanyCard(noDeposit);
    expect(card).toContain('بالمبلغ كامل');
    expect(card).not.toContain('عربون');
    expect(card).not.toContain('عند الاستلام'); // prepaid only: no COD, no balance-at-delivery
  });

  it('omits missing contact lines instead of printing undefined', () => {
    const card = renderCompanyCard(blank);
    expect(card).not.toMatch(/undefined|null|تليفون:|واتساب:|مواعيد العمل/);
    expect(card).not.toContain('رابط الدفع بإنستاباي');
  });
});

describe('get_company_info topics', () => {
  it('lists exactly the twelve topics', () => {
    expect([...COMPANY_INFO_TOPICS]).toEqual([
      'payment', 'shipping', 'returns_warranty', 'quotes', 'services', 'used_market', 'cabins', 'studio', 'projects', 'platform', 'join', 'contact',
    ]);
    expect(isCompanyInfoTopic('payment')).toBe(true);
    expect(isCompanyInfoTopic('prices')).toBe(false);
    expect(isCompanyInfoTopic(3)).toBe(false);
  });

  it.each(COMPANY_INFO_TOPICS.map((t) => [t]))('%s stays within ~200–400 tokens, links a page and names no supplier', (topic) => {
    expect(renderCompanyInfo(topic, FACTS).length).toBeGreaterThanOrEqual(150);
    for (const facts of [FACTS, blank]) {
      const text = renderCompanyInfo(topic, facts);
      expect(text.length).toBeLessThanOrEqual(1400);
      expect(text).toContain('https://montralift.com/');
      expect(text).not.toMatch(/undefined|null|مورّ?د/);
      expect(text).not.toMatch(/خلال [0-9٠-٩]+ (يوم|أيام) عمل|التوصيل خلال/);
    }
  });

  it('payment: no COD, FULL or DEPOSIT with the balance in cash, bank details and the InstaPay link', () => {
    const text = renderCompanyInfo('payment', FACTS);
    expect(text).toContain('لازم يتدفع مقدماً بتحويل بنكي أو إنستاباي (المبلغ كامل أو عربون)');
    expect(text).not.toContain('مفيش دفع عند الاستلام'); // no self-contradiction with the deposit balance
    expect(text).toContain('عربون 25%');
    expect(text).toContain('الباقي كاش عند الاستلام');
    expect(text).toContain('1234567890');
    expect(text).toContain(LINK);
    expect(text).toContain('لو ماترفعش إيصال التحويل خلال 72 ساعة');
    expect(text).not.toContain('ماوصلش');
    expect(text).toContain('https://montralift.com/orders');
    expect(text).toContain('التحويل بيغطي ثمن المنتجات بس');
    expect(text).toContain('مصاريف الشحن بتدفعها للمندوب عند الاستلام بفاتورة شحن منفصلة');
  });

  it('payment without deposits or bank details stays honest', () => {
    const text = renderCompanyInfo('payment', blank);
    expect(text).not.toContain('عربون');
    // No COD and no deposit balance: the only door payment is the courier's
    // shipping fee, on its own invoice.
    expect(text).not.toMatch(/كاش عند الاستلام|الباقي/);
    expect(text).toContain('مصاريف الشحن بتدفعها للمندوب عند الاستلام');
    expect(text).toContain('لازم يتدفع مقدماً');
    expect(text).toContain('بتظهر في صفحة الطلب');
    expect(text).not.toContain('ساعة');
  });

  it('shipping: class ranges, governorate-based final cost, no delivery promise', () => {
    const text = renderCompanyInfo('shipping', FACTS);
    expect(text).toContain('100 ج.م');
    expect(text).toContain('5,000 ج.م');
    expect(text).toContain('المحافظة');
    expect(text).not.toContain('صفحة الدفع');
    expect(text).toContain('بتتحدد لما الطلب يتشحن');
    expect(text).toContain('حجم الشحنة');
    expect(text).toContain('فاتورة شحن منفصلة');
    expect(text).toContain('للمندوب عند الاستلام');
    expect(text).toContain('ماعندناش مدة توصيل ثابتة');
  });

  it('services: Montra does not do the work, and no fee of its own is named', () => {
    const text = renderCompanyInfo('services', FACTS);
    expect(text).toContain('مش بتركّب ولا بتصين بنفسها');
    expect(text).toContain('https://montralift.com/technicians/request');
    expect(text).toContain('عقد الصيانة الدورية مع شركة');
    expect(text).not.toMatch(/ج\.م|\d%|services\/book|إيصال/);
    expect(renderCompanyInfo('contact', FACTS)).not.toContain('طوارئ');
  });

  it('quotes and join: how a customer asks for prices, and how a trader or a technician starts', () => {
    const quotes = renderCompanyInfo('quotes', FACTS);
    expect(quotes).toContain('https://montralift.com/market');
    expect(quotes).toContain('https://montralift.com/cart/quote');
    expect(quotes).toContain('أرقام التجار مش بتظهر غير كده');
    const joining = renderCompanyInfo('join', FACTS);
    expect(joining).toContain('https://montralift.com/join');
    expect(joining).toContain('https://montralift.com/profile/verification');
  });

  it('counts days as Arabic does', () => {
    expect(renderCompanyCard({ ...FACTS, returnWindowDays: 10 })).toContain('خلال 10 أيام من الاستلام');
    expect(renderCompanyInfo('returns_warranty', { ...FACTS, returnWindowDays: 14 })).toContain('خلال 14 يوم من الاستلام');
  });

  it('used_market: anyone sells and buys, and the deal is between them', () => {
    const text = renderCompanyInfo('used_market', FACTS);
    expect(text).toContain('https://montralift.com/used/new');
    expect(text).toContain('مش طرف في البيع');
  });

  it('services while Montra books the work itself: fee per type, governorate note, deposit, credited fee, booking link', () => {
    const text = renderCompanyInfo('services', { ...FACTS, managedServices: true });
    expect(text).toContain('تركيب مصعد جديد: 1,500 ج.م');
    expect(text).toContain('إصلاح عطل: 500 ج.م');
    expect(text).toContain('حسب المحافظة');
    expect(text).toContain('30%');
    expect(text).toContain('بتتخصم من قيمة التنفيذ');
    expect(text).toContain('https://montralift.com/services/book');
  });

  it('returns_warranty: window, conditions and pages', () => {
    const text = renderCompanyInfo('returns_warranty', FACTS);
    expect(text).toContain('14 يوم');
    expect(text).toContain('https://montralift.com/warranty');
    expect(text).toContain('https://montralift.com/returns');
  });

  it('cabins: deposit share, the Cabin Studio page, quotes from factories, and who installs', () => {
    const text = renderCompanyInfo('cabins', FACTS);
    expect(text).toContain('عربون 40%');
    expect(text).toContain('https://montralift.com/studio');
    expect(text).not.toContain('/design-cabin');
    expect(text).toContain('عروض أسعار من مصانع الكبائن');
    expect(text).toContain('التركيب مش داخل');
  });

  it('studio: what the customer can do there, and no price or factory', () => {
    const text = renderCompanyInfo('studio', FACTS);
    for (const needle of ['https://montralift.com/studio', 'ثلاثي الأبعاد', 'سرير', 'بضائع', 'منزلي', 'تصميم جاهز', 'لوحة التحكم', '«بسيط»', '«احترافي»', 'PDF', 'https://montralift.com/studio/designs', 'https://montralift.com/cabin-orders']) {
      expect(text).toContain(needle);
    }
    expect(text).not.toMatch(/مصنع|ج\.م/);
  });

  it('platform: one line per customer area, every page linked', () => {
    const text = renderCompanyInfo('platform', FACTS);
    for (const route of ['/categories', '/items', '/prices', '/market', '/technicians/request', '/technicians', '/used', '/used/new', '/guides', '/fault-codes', '/blog', '/studio', '/projects', '/tenders/new', '/requests', '/orders', '/returns', '/warranty', '/wallet', '/rewards', '/support', '/how-it-works']) {
      expect(text).toContain(`https://montralift.com${route}`);
    }
  });

  it('the card names every service line and points to the platform topic', () => {
    const card = renderCompanyCard(FACTS);
    for (const page of ['categories', 'market', 'technicians/request', 'used', 'studio', 'guides', 'fault-codes']) {
      expect(card).toContain(`https://montralift.com/${page}`);
    }
    expect(card).toContain('platform');
    expect(card.length).toBeLessThanOrEqual(CARD_MAX_CHARS);
  });

  it('projects and contact link their pages', () => {
    expect(renderCompanyInfo('projects', FACTS)).toContain('https://montralift.com/projects/new');
    const contact = renderCompanyInfo('contact', FACTS);
    expect(contact).toContain('https://wa.me/201016180477');
    expect(contact).toContain('https://montralift.com/support');
  });
});

describe('worst-case admin free text', () => {
  const long = 'س'.repeat(500);
  const huge: CompanyFacts = {
    ...FACTS,
    name: long,
    phone: '1'.repeat(200),
    phoneSecondary: long,
    whatsapp: '2'.repeat(200),
    email: 'a'.repeat(300) + '@x.com',
    supportEmail: long,
    businessHours: long,
    address: long,
    emergencyPhone: '3'.repeat(200),
    payment: {
      ...FACTS.payment,
      bank: {
        bankName: long,
        accountName: long,
        accountNumber: '9'.repeat(200),
        iban: 'E'.repeat(200),
        instapay: long,
        instapayLink: LINK,
        notes: long,
        isConfigured: true,
      } as any,
    },
  };

  it('keeps the card within its cap and never cuts a URL', () => {
    const card = renderCompanyCard(huge);
    expect(card.length).toBeLessThanOrEqual(CARD_MAX_CHARS);
    expect(card).toContain('https://montralift.com/fault-codes)');
    expect(card).toContain('get_company_info');
    expect(card).toContain(LINK);
  });

  it.each(COMPANY_INFO_TOPICS.map((t) => [t]))('%s stays within 1400 characters', (topic) => {
    const text = renderCompanyInfo(topic, huge);
    expect(text.length).toBeLessThanOrEqual(1400);
    expect(text).toContain('https://montralift.com/');
    expect(text).not.toMatch(/undefined|null/);
  });

  it('drops optional lines whole when over budget', () => {
    const text = renderCompanyInfo('payment', { ...huge, payment: { ...huge.payment, bank: { ...(huge.payment.bank as any), notes: long } } });
    expect(text.length).toBeLessThanOrEqual(1400);
    expect(text).toContain(LINK);
  });
});

describe('wording', () => {
  it('does not claim a third party is excluded', () => {
    expect(renderCompanyInfo('returns_warranty', FACTS)).not.toContain('طرف تاني');
    expect(renderCompanyInfo('returns_warranty', FACTS)).toContain('بنتابع الموضوع معاك مباشرة');
  });
});
