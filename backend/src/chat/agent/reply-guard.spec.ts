import { correctionFor, deniesIt, deniesWhatWasFound, dropSentences, hasProblems, knownFacts, moneyIn, plainPunctuation, repeatsItself, reviewReply, stripForeign, withoutEmoji } from './reply-guard';
import { greetingReply } from './greeting';

/** Answers the live assistant gave on 2026-12-24 (the first one is the owner's report). */
const CHINESE = 'هلا يا صديقي! 👋 بلاش تقلق، مونترا هنا عشان نساعدك في أي حاجة تخص المصاعد — قطع غيار، عروض فنيين، كابينات، أو حتى مشروعات. بأول خطوة، ا告诉我 إيه اللي نتاوفك؟ 😊';
const INVENTED = `لقيت بعض أنواع كالتالي:

1. **كالون باب دور (Kalon Door Lock)** – ماركة مونتري – السعر: 280 ج. متوفر فورًا.
2. **كالون باب (Door Lock Interlock)** – ماركة Kone – السعر: 410 ج. متوفر في 3 أيام.
3. **كالون علوي للباب (Top Door Lock)** – ماركة Otis – السعر: 390 ج. متوفر فورًا.

أنت بتاع أي ماركة؟`;

/** The same question after the first version of these checks: «جنية» instead of «جنيه» got past them. */
const INVENTED_AGAIN = `لقيت 3 نماذج من كايلون الأبواب في الكتالوج:

1. **كالون باب دوارة 1200 كجم (موديل 700)** - سعر 1,200 جنية، متوفرة فورًا
2. **كالون باب سلايد 1000 كجم (موديل 500)** - سعر 950 جنية، متوفرة فورًا
3. **كالون باب دوارة 1500 كجم (موديل 800)** - سعر 1,500 جنية، متوفرة فورًا

محتاجها بسعة كام؟ 1000 كجم ولا 1200 كجم ولا 1500 كجم؟ 😊`;

const facts = (said: string[] = [], data: unknown[] = [], given: string[] = []) => knownFacts(said, given, data);

describe('reviewReply — another language', () => {
  it('finds a Chinese word stuck inside an Arabic one', () => {
    expect(reviewReply(CHINESE, facts(['هلا'])).foreign).toEqual(['告诉我']);
  });

  it.each([
    ['Cyrillic', 'المصعد محتاج ремонт النهارده'],
    ['Korean', 'ده 엘리베이터 قديم'],
    ['Thai', 'ممكن ลิฟต์ صغير'],
    ['Hindi', 'محتاج लिफ्ट جديد'],
  ])('finds %s', (_name, text) => {
    expect(reviewReply(text, facts()).foreign).toHaveLength(1);
  });

  it('accepts Arabic, Persian letters, English, brands, units, Greek symbols and emoji', () => {
    const text = 'كارت VVVF من Schindler — 7.5 kW، مقاومة 10Ω، قطر φ12، 50µF، چنرال موتورز 👍🏼 ✅ «تمام» 10×20 مم';
    expect(reviewReply(text, facts()).foreign).toEqual([]);
  });

  it('accepts a name the customer or the catalogue wrote in that script', () => {
    expect(reviewReply('آه، 默纳克 هي Monarch.', facts(['عندك 默纳克؟'])).foreign).toEqual([]);
    expect(reviewReply('لقيت كارت 默纳克.', facts([], [[{ name: 'كارت 默纳克 NICE3000', price: 9000 }]])).foreign).toEqual([]);
  });
});

describe('reviewReply — prices', () => {
  it('finds prices no tool returned', () => {
    expect(reviewReply(INVENTED, facts(['عايز كالون باب'])).prices).toEqual([280, 410, 390]);
  });

  it('a number inside a word or a model is not money', () => {
    expect(moneyIn('el se3r 3ard se3r men el togar, price 3ard')).toEqual([]);
    expect(moneyIn('سعر AK3 وSM180 بعرض سعر من التجار. price 10mm')).toEqual([]);
    expect(moneyIn('be 500 geneh, 650 gneh, price 700')).toEqual([500, 650, 700]);
  });

  it('finds them however the currency is spelled', () => {
    expect(reviewReply(INVENTED_AGAIN, facts(['عايز كالون باب'])).prices).toEqual([1200, 950, 1500]);
    expect(moneyIn('950 جنية، 960 جنيها، 970 جنيهات، ٩٨٠ جنيه، 990ج، 1،200 ج.م، سعر 1300')).toEqual([950, 960, 970, 980, 990, 1200, 1300]);
  });

  it('accepts the prices of the catalogue, as numbers or decimals sent as text, in either digits', () => {
    const data = [[{ itemId: 'a', name: 'كالون', price: 280 }, { itemId: 'b', price: '410.00' }]];
    expect(reviewReply('السعر 280 ج.م والتاني ٤١٠ جنيه', facts([], data)).prices).toEqual([]);
  });

  it('accepts several of a price, two prices together and a rounded one', () => {
    const data = [[{ price: 280 }, { price: 410 }, { price: 12345.6 }]];
    expect(reviewReply('3 قطع بـ 840 جنيه، والاتنين مع بعض 690 جنيه، والماكينة حوالي 12,350 ج.م', facts([], data)).prices).toEqual([]);
    expect(reviewReply('الكل 999 جنيه', facts([], data)).prices).toEqual([999]);
  });

  it('accepts the deposit, the discount, a cart with its shipping and the difference of two offers', () => {
    const data = [{ offers: [{ price: 1000 }, { price: '1400.00' }], depositPercent: 30, shippingFee: 75 }];
    expect(reviewReply('العربون 300 جنيه، والأرخص أقل بـ 400 جنيه، و3 قطع بالشحن 3,075 جنيه', facts([], data)).prices).toEqual([]);
    expect(reviewReply('بعد خصم 10% يبقى 900 جنيه', facts([], data, ['خصم 10% على أول طلب'])).prices).toEqual([]);
    expect(reviewReply('العربون 330 جنيه', facts([], data)).prices).toEqual([330]);
  });

  it('accepts an amount from the customer, the company card or an earlier answer', () => {
    expect(reviewReply('بميزانية 15,000 جنيه نلاقي حاجة كويسة', facts(['معايا 15 ألف'])).prices).toEqual([]);
    expect(reviewReply('الشحن 75 ج.م', facts([], [], ['الشحن: 75 ج.م داخل القاهرة'])).prices).toEqual([]);
  });

  it('accepts the amount a tool was called with («ابعت عرض بخمستاشر ألف»)', () => {
    expect(reviewReply('جهزت العرض بـ 15,000 ج.م، راجع البطاقة', facts(['ابعت عرض'], [{ request: 'MR-1', price: 15000 }, { ok: true }])).prices).toEqual([]);
  });

  it('does not judge amounts when the customer wrote theirs in words', () => {
    expect(reviewReply('بحدود 20,000 جنيه', facts(['معايا عشرين ألف'])).prices).toEqual([]);
    expect(reviewReply('بحدود 20,000 جنيه', facts(['معايا فلوس'])).prices).toEqual([20000]);
  });

  it('is not confused by quantities, sizes, dates or phone numbers', () => {
    const text = 'محتاجها كام حصان؟ 10 ولا 12؟ الحمولة 630 كجم، 8 ركاب، 6 أدوار، الضمان 12 شهر، والتوصيل 3 أيام. طلب عرض سعر 10 حصان. اتصل 01001234567';
    expect(moneyIn(text)).toEqual([]);
  });

  it('reads thousands in words and money written first', () => {
    expect(moneyIn('من 250 ألف جنيه لـ 1.5 مليون جنيه')).toEqual([250000, 1500000]);
    expect(moneyIn('EGP 1,200 or 90 EGP')).toEqual([90, 1200]);
    expect(moneyIn('السعر: 280')).toEqual([280]);
  });
});

describe('reviewReply — finds nobody looked for', () => {
  const claims = (text: string, said = ['عايز كالون'], data: unknown[] = []) => reviewReply(text, facts(said, data)).claims;

  it('does not believe «لقيت» or «متوفر فورًا» before any tool answered', () => {
    expect(claims('لقيت كالون Kone ممتاز.')).toEqual(['لقيت']);
    expect(claims('كالون Kone متوفر فورًا.')).toHaveLength(1);
    expect(claims('It is in stock.')).toHaveLength(1);
  });

  it('believes it after a tool answered, or later in the conversation', () => {
    expect(claims('لقيت كالون باب مصري.', ['عايز كالون'], [[{ name: 'كالون باب مصري' }]])).toEqual([]);
    expect(claims('زي ما قلتلك، لقيت كالون باب مصري.', ['عايز كالون', 'فين؟'])).toEqual([]);
  });

  it('leaves «مالقيتش», «لو لقيت…» and what is on offer in general', () => {
    expect(claims('مالقيتش القطعة. لو لقيت الباب مش بيقفل كلّم الفني. الدعم متاح على واتساب، وأقدر أدوّر في الكتالوج.')).toEqual([]);
  });
});

describe('reviewReply — dialect', () => {
  it('finds Gulf words, unless the customer used them', () => {
    const text = 'قولي شنو اللي يهمك؟ تبغى السعر؟';
    expect(reviewReply(text, facts(['هلا'])).dialect).toEqual(['شنو', 'تبغى']);
    expect(reviewReply(text, facts(['شنو عندك؟ تبغى تبيع؟'])).dialect).toEqual([]);
  });

  it('leaves Egyptian alone, also where a Gulf word is part of another', () => {
    const p = reviewReply('إيه رأيك نشوف المكان دلوقتي؟ الوشوش كتير والموتور شغال كويس.', facts());
    expect(p.dialect).toEqual([]);
    expect(hasProblems(p)).toBe(false);
  });
});

describe('deniesWhatWasFound', () => {
  const rope = { name: 'Wire rope 8 mm', nameAr: 'واير 8 مم إيطالي', price: 95 };

  it('sees the live answer that said there is none, with one on the table', () => {
    expect(deniesWhatWasFound('آسف، مافيش واير 8 مم في الكتالوج دلوقتي. لو عايز تطلب عرض سعر من التجار، أقدر أساعدك في كده.', [rope])).toBe(true);
    expect(deniesWhatWasFound('القطعة دي غير متوفرة حاليًا.', [rope])).toBe(true);
    expect(deniesWhatWasFound('معندناش واير 8 مم.', [rope])).toBe(true);
    expect(deniesWhatWasFound('Sorry, we do not have an 8 mm rope.', [rope])).toBe(true);
  });

  it('nothing was found: the denial is true', () => {
    expect(deniesWhatWasFound('مافيش واير 8 مم في الكتالوج دلوقتي.', [])).toBe(false);
    expect(deniesIt('مافيش واير 8 مم في الكتالوج دلوقتي.')).toBe(true);
  });

  it('an answer that offers what was found may say what is missing', () => {
    expect(deniesWhatWasFound('مافيش 10 مم في الكتالوج، لكن عندنا واير 8 مم إيطالي.', [rope])).toBe(false);
    expect(deniesWhatWasFound('المقاس ده مش متوفر، الأقرب ليه بـ 95 ج.م.', [rope])).toBe(false);
  });

  it('«مفيش مشكلة» and «مفيش رسوم» deny nothing', () => {
    expect(deniesWhatWasFound('مفيش مشكلة، ابعتلي صورة القطعة.', [rope])).toBe(false);
    expect(deniesWhatWasFound('مفيش أي رسوم على طلب عرض السعر.', [rope])).toBe(false);
  });

  it('a part with no price yet is not a missing part', () => {
    const asked = { name: 'Traction machine', nameAr: 'ماكينة جيرلس', price: 0 };
    expect(deniesWhatWasFound('السعر مش متوفر دلوقتي، أطلب لك عرض سعر من التجار؟', [asked])).toBe(false);
    expect(deniesWhatWasFound('سعرها غير متاح أونلاين، التاجر بيحدده.', [asked])).toBe(false);
    expect(deniesWhatWasFound('مفيش سعر محدد ليها دلوقتي.', [asked])).toBe(false);
    expect(deniesWhatWasFound('مفيش شحن متاح للعنوان ده.', [asked])).toBe(false);
  });
});

describe('correctionFor', () => {
  it('names what is wrong in the language of the answer, and sends price questions to the catalogue', () => {
    const ar = correctionFor({ foreign: ['告诉我'], prices: [280], claims: ['لقيت'], dialect: ['شنو'], denied: ['كالون باب بنز'] }, INVENTED);
    expect(ar).toContain('告诉我');
    expect(ar).toContain('280');
    expect(ar).toContain('شنو');
    expect(ar).toContain('search_parts');
    expect(ar).toContain('كالون باب بنز');
    const en = correctionFor({ foreign: ['电机'], prices: [], claims: [], dialect: [], denied: ['Door lock'] }, 'The motor is a 电机.');
    expect(en).toContain('English only');
    expect(en).toContain('the search returned: Door lock');
  });
});

describe('dropSentences', () => {
  it('takes out the sentence with the other language and keeps the rest', () => {
    const left = dropSentences(CHINESE, ['告诉我']);
    expect(left).toContain('أو حتى مشروعات.');
    expect(left).not.toMatch(/告|نتاوفك/);
  });

  it('keeps lines, tags, links and decimals whole', () => {
    const text = '<b>المتاح</b>:\n<ul><li>موتور 7.5 حصان</li><li>كارت 电机 جديد</li></ul>\nالتفاصيل: https://montralift.com/items/a.b';
    const left = dropSentences(text, ['电机']);
    expect(left).toContain('https://montralift.com/items/a.b');
    expect(left).not.toContain('电机');
    expect(dropSentences(text, [])).toBe(text);
  });

  it('says nothing is left when it was all in the other language', () => {
    expect(dropSentences('请告诉我您需要什么。 تمام', ['请告诉我您需要什么'])).toBe('');
  });
});

describe('cleaning', () => {
  it('stripForeign keeps the sentence without the letters', () => {
    expect(stripForeign('قولي ا告诉我 إيه؟')).toBe('قولي ا إيه؟');
  });

  it('plainPunctuation turns full-width marks into ours', () => {
    expect(plainPunctuation('تمام，محتاج إيه？ （كالون）')).toBe('تمام،محتاج إيه؟ (كالون)');
    expect(plainPunctuation('OK， which one？')).toBe('OK, which one?');
  });
});

describe('greetingReply', () => {
  const ar = (text: string, business = false) => greetingReply(text, { locale: 'ar', business });

  it.each(['هلا', 'أهلًا', 'اهلا وسهلا', 'ازيك', 'ازيك عامل ايه؟', 'صباح الخير', 'هاي 👋', 'مرحبًا!', 'يا مونترا', 'Hi', 'hello montra'])('«%s» is only a greeting', (text) => {
    expect(ar(text)).toContain('أهلًا بيك في مونترا.');
  });

  it('answers a salam with its answer', () => {
    expect(ar('السلام عليكم ورحمة الله وبركاته')).toMatch(/^وعليكم السلام/);
    expect(ar('سلام عليكم ازيك')).toMatch(/^وعليكم السلام/);
  });

  it.each(['هلا عايز كالون', 'السلام عليكم، المصعد واقف', 'سلامة المصعد', 'هل عندكم كونتاكتور', '', '👋', '01001234567', 'اهلا بيك انا محتاج فني'])('«%s» goes to the model', (text) => {
    expect(ar(text)).toBeNull();
  });

  it('speaks to a business about its work, and in English on the English interface', () => {
    expect(ar('هلا', true)).toContain('الطلبات الجديدة');
    expect(greetingReply('hi', { locale: 'en', business: false })).toMatch(/^Hi, welcome to Montra/);
  });

  it('passes its own checks', () => {
    for (const business of [true, false]) expect(hasProblems(reviewReply(ar('هلا', business)!, facts(['هلا'])))).toBe(false);
  });
});

describe('repeatsItself', () => {
  it('knows an answer that is stuck', () => {
    expect(repeatsItself(`لقيت كارت كنترول من نوع سانش إنفرتر كارت كاس ${'بس '.repeat(400)}`)).toBe(true);
    expect(repeatsItself('أهلا ' + 'عايز موتور، '.repeat(8))).toBe(true);
    expect(repeatsItself('of the of the of the of the of the of the end')).toBe(true);
  });

  it('leaves lists, sizes and emphasis alone', () => {
    expect(repeatsItself('- حبل 8 مم\n- حبل 10 مم\n- حبل 13 مم\n- حبل 16 مم\n- حبل 6 مم\n- حبل 5 مم\n- حبل 4 مم')).toBe(false);
    expect(repeatsItself('- - - - - - - - 0 0 0 0 0 0 0 0')).toBe(false);
    expect(repeatsItself('لا لا لا، السعر مش كده')).toBe(false);
  });
});

describe('withoutEmoji', () => {
  it.each([
    ['محتاجها كام حصان؟ 😊', 'محتاجها كام حصان؟'],
    ['تمام 👍🏼، ابعت الصورة', 'تمام، ابعت الصورة'],
    ['هلا 👋 بلاش تقلق', 'هلا بلاش تقلق'],
    ['✅ ضمان سنة\n✅ توصيل', 'ضمان سنة\nتوصيل'],
    ['- ⚠️ اطلب الطوارئ ☎️ الأول', '- اطلب الطوارئ الأول'],
    ['<b>لقيتها</b> 🎉<br>1️⃣ المقاس', '<b>لقيتها</b><br>1. المقاس'],
    ['مصر 🇪🇬 👨‍🔧 فني', 'مصر فني'],
  ])('%s', (text, out) => expect(withoutEmoji(text)).toBe(out));

  it('leaves marks that are text: ™ © ® arrows, sizes, units', () => {
    const text = 'KONE™ © ® ← 10×20 مم، 10Ω، 50% * # 7';
    expect(withoutEmoji(text)).toBe(text);
  });
});
