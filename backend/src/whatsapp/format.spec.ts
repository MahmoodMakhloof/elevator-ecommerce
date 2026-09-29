import {
  htmlToWhatsApp,
  formatBotReply,
  formatNotification,
  capMessage,
  markdownToWhatsApp,
  priceLabel,
  MAX_MESSAGE_CHARS,
  withCartLink,
} from './format';

describe('htmlToWhatsApp', () => {
  it('turns <b>/<strong> into WhatsApp bold', () => {
    expect(htmlToWhatsApp('ده <b>موتور</b> و <strong>ترس</strong>')).toBe('ده *موتور* و *ترس*');
  });

  it('turns <i>/<em> into WhatsApp italics', () => {
    expect(htmlToWhatsApp('<i>مهم</i> <em>جدا</em>')).toBe('_مهم_ _جدا_');
  });

  it('turns list items into bullets on their own lines', () => {
    expect(htmlToWhatsApp('<ul><li>واحد</li><li>اتنين</li></ul>')).toBe('• واحد\n• اتنين');
  });

  it('turns <br> and paragraphs into newlines', () => {
    expect(htmlToWhatsApp('<p>سطر</p><p>تاني<br>تالت</p>')).toBe('سطر\n\nتاني\nتالت');
  });

  it('strips unknown tags and decodes entities', () => {
    expect(htmlToWhatsApp('<span class="x">A &amp; B &lt;3 &quot;q&quot; &#39;s&#39; &nbsp;ok</span>')).toBe(
      'A & B <3 "q" \'s\' ok',
    );
  });

  it('collapses runs of blank lines and trims', () => {
    expect(htmlToWhatsApp('\n\n<p>a</p>\n\n\n\n<p>b</p>\n')).toBe('a\n\nb');
  });

  it('does not produce empty bold markers', () => {
    expect(htmlToWhatsApp('x<b> </b>y')).toBe('x y');
  });
});

describe('formatBotReply', () => {
  const base = 'https://montralift.com';
  const part = (i: number, extra: Record<string, unknown> = {}) => ({
    itemId: `id-${i}`,
    name: `Part ${i}`,
    nameAr: `قطعة ${i}`,
    price: 1000 * i,
    inStock: true,
    image: null,
    category: null,
    ...extra,
  });

  it('returns the formatted text alone when there are no parts', () => {
    expect(formatBotReply('<b>أهلاً</b>', [], base)).toBe('*أهلاً*');
  });

  it('appends parts with an Arabic name, price and a slug link', () => {
    const out = formatBotReply('لقيتلك دي:', [part(1, { slug: 'موتور-كوني' })], base);
    expect(out).toContain('• قطعة 1 — 1,000 ج.م');
    expect(out).toContain(`${base}/items/${encodeURIComponent('موتور-كوني')}`);
  });

  it('falls back to the item id when there is no slug', () => {
    const out = formatBotReply('x', [part(2)], base);
    expect(out).toContain(`${base}/items/id-2`);
  });

  it('falls back to the English name when there is no Arabic name', () => {
    const out = formatBotReply('x', [part(3, { nameAr: null })], base);
    expect(out).toContain('• Part 3 — 3,000 ج.م');
  });

  it('includes at most 4 parts', () => {
    const out = formatBotReply('x', [1, 2, 3, 4, 5, 6].map((i) => part(i)), base);
    expect((out.match(/^• /gm) ?? []).length).toBe(4);
    expect(out).not.toContain('id-5');
  });

  it('strips a trailing slash from the base url', () => {
    expect(formatBotReply('x', [part(1)], `${base}/`)).toContain(`${base}/items/id-1`);
  });

  it('never exposes supplier data even if a part carries it', () => {
    const out = formatBotReply('x', [part(1, { supplierId: 'sup-9', supplierName: 'Secret Co' })], base);
    expect(out).not.toContain('sup-9');
    expect(out).not.toContain('Secret Co');
  });

  it('hard-caps the message length', () => {
    const out = formatBotReply('ا'.repeat(10_000), [part(1)], base);
    expect(out.length).toBeLessThanOrEqual(MAX_MESSAGE_CHARS);
  });
});

describe('capMessage', () => {
  it('leaves short text alone', () => {
    expect(capMessage('abc')).toBe('abc');
  });
  it('truncates long text with an ellipsis within the cap', () => {
    const out = capMessage('x'.repeat(4000));
    expect(out.length).toBe(MAX_MESSAGE_CHARS);
    expect(out.endsWith('…')).toBe(true);
  });
});

describe('formatNotification', () => {
  const traderUrl = 'https://trader.montralift.com';

  it('builds a bell/title/message/link notification with an absolute trader link', () => {
    expect(
      formatNotification({ title: 'طلب جديد', message: 'عندك طلب', link: '/dashboard/orders/1' }, traderUrl),
    ).toBe('🔔 *طلب جديد*\nعندك طلب\nhttps://trader.montralift.com/dashboard/orders/1');
  });

  it('omits the link line when there is no link', () => {
    expect(formatNotification({ title: 'T', message: 'M', link: null }, traderUrl)).toBe('🔔 *T*\nM');
  });

  it('drops links that point off our own domain', () => {
    expect(formatNotification({ title: 'T', message: 'M', link: 'https://evil.example/x' }, traderUrl)).toBe(
      '🔔 *T*\nM',
    );
  });

  it('keeps an absolute link that is on the trader domain', () => {
    expect(
      formatNotification({ title: 'T', message: 'M', link: 'https://trader.montralift.com/dashboard' }, traderUrl),
    ).toBe('🔔 *T*\nM\nhttps://trader.montralift.com/dashboard');
  });

  it('removes markup from title and message', () => {
    expect(formatNotification({ title: '<b>T</b>', message: '<p>M</p>' }, traderUrl)).toBe('🔔 *T*\nM');
  });
});

/**
 * The prod reply that triggered T12 (2026-09, WhatsApp): the bot answered
 * «عندك كوالين؟» with inline Markdown product images while every part carried
 * a zero price, because nearly the whole catalog has no supplier offer yet.
 */
const PROD_KALON_REPLY = [
  'عندنا بعض أنواع الكوالين لكن كلها للأسف غير متوفرة حالياً. إليك الأنواع اللي كنا نعرضها:',
  '',
  '• *كامة تي تي أي رفيعة - تركي* ![صورة](https://api.montralift.com/uploads/catalog/media/products/door-cam-onersan-turkish/cc49cb1b3fc2.webp)',
  '  — 0 ج.م',
  '• **كالون باب نصف أوتوماتيك** ![صورة](https://api.montralift.com/uploads/catalog/media/products/door-lock-semi/aa11bb22cc33.webp)',
  '  السعر: 0 ج.م',
  '',
  'لو محتاج تفاصيل أكتر، شوف [صفحة الكوالين](https://montralift.com/categories/kalon).',
].join('\n');

const UNPRICED_PARTS = [
  { itemId: 'k1', name: 'Cam', nameAr: 'كامة تي تي أي رفيعة - تركي', price: 0, slug: 'كامة-تركي' },
  { itemId: 'k2', name: 'Semi-auto lock', nameAr: 'كالون باب نصف أوتوماتيك', price: null, slug: 'كالون-نصف-اوتوماتيك' },
];

describe('markdownToWhatsApp', () => {
  it('drops Markdown images entirely', () => {
    expect(markdownToWhatsApp('قبل ![صورة](https://x.com/a.jpg) بعد')).toBe('قبل بعد');
    expect(markdownToWhatsApp('سطر\n![صورة](https://x.com/a.jpg)\nسطر')).toBe('سطر\nسطر');
  });

  it('turns **bold** and __bold__ into WhatsApp *bold*', () => {
    expect(markdownToWhatsApp('ده **موتور** و __ترس__')).toBe('ده *موتور* و *ترس*');
  });

  it('turns headings into a bold line and dash or star bullets into •', () => {
    expect(markdownToWhatsApp('### الأسعار\n- واحد\n* اتنين\n+ تلاتة')).toBe('*الأسعار*\n• واحد\n• اتنين\n• تلاتة');
  });

  it('keeps a link as "label: url" so WhatsApp can open it', () => {
    expect(markdownToWhatsApp('شوف [الضمان](https://montralift.com/warranty)')).toBe(
      'شوف الضمان: https://montralift.com/warranty',
    );
    expect(markdownToWhatsApp('[https://montralift.com](https://montralift.com)')).toBe('https://montralift.com');
    expect(markdownToWhatsApp('[نص](javascript:void)')).toBe('نص');
  });

  it('removes backticks, code fences and horizontal rules', () => {
    expect(markdownToWhatsApp('```\nكود\n```\nاكتب `موظف`\n---\nتم')).toBe('كود\nاكتب موظف\n\nتم');
  });

  it('removes a zero price the model wrote in prose', () => {
    expect(markdownToWhatsApp('كالون\nالسعر: 0 ج.م\nمتوفر')).toBe('كالون\nمتوفر');
    expect(markdownToWhatsApp('كالون بسعر 0 جنيه')).toBe('كالون');
    expect(markdownToWhatsApp('كالون بـ 1,200 ج.م و 10 ج.م')).toBe('كالون بـ 1,200 ج.م و 10 ج.م');
  });

  it('keeps a Latin fault code after an inline code fence', () => {
    expect(markdownToWhatsApp('```Error E12``` ظهر')).toBe('Error E12 ظهر');
    expect(markdownToWhatsApp('```js\nE12\n```')).toBe('E12');
  });

  it('does not eat the start of a longer Arabic word or leave empty parens', () => {
    expect(markdownToWhatsApp('رقم 0 جنيهات')).toBe('رقم 0 جنيهات');
    expect(markdownToWhatsApp('كالون (0 ج.م) متوفر')).toBe('كالون متوفر');
  });

  it('leaves WhatsApp-style text from htmlToWhatsApp untouched', () => {
    expect(markdownToWhatsApp('*موتور* و _مهم_\n• واحد')).toBe('*موتور* و _مهم_\n• واحد');
  });
});

describe('priceLabel', () => {
  it('prints a real price and nothing for a missing, zero or broken one', () => {
    expect(priceLabel(1200)).toBe('1,200 ج.م');
    expect(priceLabel(99.5)).toBe('99.5 ج.م');
    for (const bad of [0, -5, null, undefined, NaN, 'abc', '']) expect(priceLabel(bad)).toBeNull();
  });
});

describe('formatBotReply — the prod كوالين reply', () => {
  const base = 'https://montralift.com';

  it('sends no image Markdown, no ** and no "0 ج.م", and keeps every product link', () => {
    const out = formatBotReply(PROD_KALON_REPLY, UNPRICED_PARTS, base);

    expect(out).not.toContain('![');
    expect(out).not.toContain('](');
    expect(out).not.toContain('**');
    expect(out).not.toContain('.webp');
    expect(out).not.toMatch(/(?<![\d,.])0\s*ج\.م/);
    expect(out).toContain('عندنا بعض أنواع الكوالين');
    expect(out).toContain('• *كامة تي تي أي رفيعة - تركي*');
    expect(out).toContain('• *كالون باب نصف أوتوماتيك*');
    expect(out).toContain('صفحة الكوالين: https://montralift.com/categories/kalon');
    expect(out).toContain(`• كامة تي تي أي رفيعة - تركي — السعر عند الطلب\n  ${base}/items/${encodeURIComponent('كامة-تركي')}`);
    expect(out).toContain(`• كالون باب نصف أوتوماتيك — السعر عند الطلب\n  ${base}/items/${encodeURIComponent('كالون-نصف-اوتوماتيك')}`);
  });

  it('says "السعر عند الطلب" for an unpriced part', () => {
    const out = formatBotReply('x', UNPRICED_PARTS, base);
    expect(out).toContain('• كامة تي تي أي رفيعة - تركي — السعر عند الطلب');
    expect(out).toContain('• كالون باب نصف أوتوماتيك — السعر عند الطلب');
  });

  it('still prints the price of a priced part', () => {
    const out = formatBotReply('x', [{ itemId: 'm', name: 'Motor', nameAr: 'موتور', price: 9000, slug: null }], base);
    expect(out).toContain('• موتور — 9,000 ج.م');
  });
});

describe('withCartLink', () => {
  const url = 'https://montralift.com/cart/share/AbCdEfGhIjKlMnOpQrStUv';

  it('leaves a reply that already carries the link alone', () => {
    expect(withCartLink(`اتفضل: ${url}`, url)).toBe(`اتفضل: ${url}`);
  });

  it('appends the link when the model dropped or mangled it', () => {
    expect(withCartLink('سلتك جاهزة', url)).toBe(`سلتك جاهزة\n\n🛒 سلتك جاهزة: ${url}`);
  });

  it('never cuts the link off a long reply', () => {
    const out = withCartLink('x'.repeat(5000), url);
    expect(out.endsWith(url)).toBe(true);
    expect(out.length).toBeLessThanOrEqual(3500);
  });

  it('is a no-op without a link', () => {
    expect(withCartLink('hi', null)).toBe('hi');
  });
});
