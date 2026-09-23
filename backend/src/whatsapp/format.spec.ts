import {
  htmlToWhatsApp,
  formatBotReply,
  formatNotification,
  capMessage,
  MAX_MESSAGE_CHARS,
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
