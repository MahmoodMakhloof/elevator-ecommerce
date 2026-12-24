import { fullLinks, linksToCards, mayLink, plainLinks } from './reply-links';

const S = 'https://montralift.com';
const run = (text: string) => linksToCards(text, S, 'ar');

describe('linksToCards', () => {
  it('a line that only leads to a page becomes the card', () => {
    const r = run(`كود 16 معناه كذا.\n\n[رابط التفاصيل](${S}/fault-codes/kas/control-card/16)`);
    expect(r.text).toBe('كود 16 معناه كذا.');
    expect(r.cards).toEqual([{ kind: 'link', title: 'رابط التفاصيل', link: { web: '/fault-codes/kas/control-card/16', app: '/fault-codes/kas/control-card/16' } }]);
    expect(run(`تمام.\nرابط الدليل: ${S}/guides/أقفال-الأبواب`)).toMatchObject({ text: 'تمام.', cards: [{ title: 'دليل الصيانة', link: { app: '/guides/أقفال-الأبواب' } }] });
    expect(run(`اختار فني.\nللمزيد من التفاصيل: [هنا](${S}/technicians/request).`)).toMatchObject({ text: 'اختار فني.', cards: [{ title: 'اطلب فنيًا' }] });
  });

  it('so does the line that only pointed at it', () => {
    expect(run(`اطلب فني وهيوصلك عروض.\nمن هنا:\n[اطلب فني](${S}/technicians/request)`)).toMatchObject({ text: 'اطلب فني وهيوصلك عروض.', cards: [{ title: 'اطلب فني' }] });
    expect(run(`تمام.\n\nالرابط:\n\n${S}/guides/الأوفرلود`).text).toBe('تمام.');
    // With words of its own it stays: the card is right under it.
    expect(run(`تقدر تطلب فني من هنا:\n[اطلب فني](${S}/technicians/request)`).text).toBe('تقدر تطلب فني من هنا:');
    expect(run('من هنا:\nالمعادي').text).toBe('من هنا:\nالمعادي');
  });

  it('inside a sentence a bare link is read as the name of its page, so the sentence is not cut short', () => {
    const r = run(`تقدر تبيع الموتور من هنا: [رابط](${S}/used/new) — هتحتاج تسجّل.`);
    expect(r.text).toBe('تقدر تبيع الموتور من هنا: «أضف إعلان مستعمل» — هتحتاج تسجّل.');
    expect(r.cards).toEqual([{ kind: 'link', title: 'أضف إعلان مستعمل', link: { web: '/used/new', app: '/used/new' } }]);
    expect(run(`اختار الطلب واضغط «طلب إرجاع»، وتابع من ${S}/returns.`).text).toBe('اختار الطلب واضغط «طلب إرجاع»، وتابع من «طلبات الإرجاع».');
    expect(linksToCards(`Follow it from ${S}/orders and tell me.`, S, 'en').text).toBe('Follow it from “My orders” and tell me.');
    // A page with no name of its own: nothing, and no colon that leads to nothing.
    expect(run(`شوف التفاصيل هنا: ${S}/some-page — وبعدها كلمنا.`).text).toBe('شوف التفاصيل هنا — وبعدها كلمنا.');
    expect(run(`ابعتها من هنا: ${S}/cart/quote.`).cards[0]).toMatchObject({ title: 'ابعت طلب عروض الأسعار', link: { app: '/shop/quote' } });
    expect(run(`تابعها من ${S}/technicians/contracts`).cards[0]).toMatchObject({ link: { app: '/technicians/contracts' } });
  });

  it('inside a sentence its words stay', () => {
    const r = run(`تقدر تشوف [دليل الأوفرلود](${S}/guides/الأوفرلود) وتكلمنا.`);
    expect(r.text).toBe('تقدر تشوف دليل الأوفرلود وتكلمنا.');
    expect(r.cards[0]).toMatchObject({ title: 'دليل الأوفرلود', link: { web: '/guides/الأوفرلود' } });
  });

  it('each page once, with the app’s own screen where it has one', () => {
    const r = run(`${S}/services/book\n${S}/services/book\n${S}/items/كالون-باب\n${S}/warranty`);
    expect(r.cards.map((c) => c.link)).toEqual([{ web: '/services/book', app: '/technicians/request' }, { web: '/items/كالون-باب', app: '/shop/item/كالون-باب' }, { web: '/warranty' }]);
  });

  it('a page written without the address of the site is a link too', () => {
    const text = fullLinks('الاهتزاز له أسباب كتير.\n\nالدليل: /guides/المصعد-يهتز', S);
    expect(run(text)).toMatchObject({ text: 'الاهتزاز له أسباب كتير.', cards: [{ title: 'دليل الصيانة', link: { web: '/guides/المصعد-يهتز' } }] });
    expect(fullLinks('[الدليل](/guides/الأوفرلود) أو /fault-codes', S)).toBe(`[الدليل](${S}/guides/الأوفرلود) أو ${S}/fault-codes`);
    expect(mayLink('الدليل: /guides/الأوفرلود')).toBe(true);
    for (const plain of ['إصلاح/صيانة 1/2 بوصة', 'and/or 24/7', 'https://montralift.com/guides/a', '</b>/بيت']) {
      expect(fullLinks(plain, S)).toBe(plain);
    }
    expect(mayLink('إصلاح/صيانة 24/7')).toBe(false);
  });

  it('leaves other sites, prices and plain text alone', () => {
    const text = 'ادفع هنا: https://ipn.eg/S/montra/instapay/AbC123\nالسعر: 350 ج.م';
    expect(run(text)).toEqual({ text, cards: [] });
    expect(run(`[صفحتنا](https://example.com/a)`).text).toBe('صفحتنا: https://example.com/a');
    expect(run('مش محتاج رابط.')).toEqual({ text: 'مش محتاج رابط.', cards: [] });
  });

  it('never leaves an empty answer', () => {
    expect(run(`${S}/fault-codes`).text).toBe(`${S}/fault-codes`);
  });

  it('plain text elsewhere', () => {
    expect(plainLinks(`[طلب فني](${S}/technicians/request)`)).toBe(`طلب فني: ${S}/technicians/request`);
  });
});
