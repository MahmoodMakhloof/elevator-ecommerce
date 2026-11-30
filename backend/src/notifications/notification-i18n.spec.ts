import { ar } from '../i18n/messages/ar';
import { en } from '../i18n/messages/en';
import { labelParam, money, msg, notificationI18n, renderI18n, renderNotificationText } from './notification-i18n';

describe('renderNotificationText', () => {
  const shipped = {
    title: 'طلبك في الطريق',
    message: 'اتشحن جزء من طلبك وهو في الطريق إليك. الطلب: ORD-1',
    metadata: { orderId: 'o1', ...notificationI18n('subOrder.SHIPPED.title', 'subOrder.SHIPPED.body', { orderNumber: 'ORD-1' }) },
  };

  it('renders the keyed message in English', () => {
    expect(renderNotificationText(shipped, 'en')).toEqual({
      title: 'Your order is on its way',
      body: 'Part of your order has shipped and is on its way to you. Order: ORD-1',
    });
    expect(renderNotificationText(shipped, 'en-US').title).toBe('Your order is on its way');
  });

  it('always returns the stored text for Arabic (and unknown / missing locales)', () => {
    const stored = { title: shipped.title, body: shipped.message };
    expect(renderNotificationText(shipped, 'ar')).toEqual(stored);
    expect(renderNotificationText(shipped, 'ar-EG')).toEqual(stored);
    expect(renderNotificationText(shipped, null)).toEqual(stored);
    expect(renderNotificationText(shipped, 'xx')).toEqual(stored);
  });

  it('the Arabic template reproduces the stored Arabic', () => {
    expect(renderI18n(shipped.metadata.i18n, 'ar')).toEqual({ title: shipped.title, body: shipped.message });
  });

  it('falls back to the stored text when there is nothing (valid) to render', () => {
    const stored = { title: 'T', body: 'M' };
    const base = { title: 'T', message: 'M' };
    expect(renderNotificationText({ ...base }, 'en')).toEqual(stored);
    expect(renderNotificationText({ ...base, metadata: null }, 'en')).toEqual(stored);
    expect(renderNotificationText({ ...base, metadata: 'x' }, 'en')).toEqual(stored);
    expect(renderNotificationText({ ...base, metadata: { i18n: 'x' } }, 'en')).toEqual(stored);
    // Unknown keys.
    expect(renderNotificationText({ ...base, metadata: { i18n: { title: 'nope', body: 'subOrder.SHIPPED.body' } } }, 'en')).toEqual(stored);
    // A placeholder left unfilled.
    expect(renderNotificationText({ ...base, metadata: { i18n: { title: 'subOrder.SHIPPED.title', body: 'subOrder.SHIPPED.body' } } }, 'en')).toEqual(stored);
    // A nested label with an unknown key, or a malformed money param.
    expect(
      renderNotificationText({ ...base, metadata: notificationI18n('order.statusChanged.title', 'order.statusChanged.body', { orderNumber: '1', status: msg('orderStatus.NOPE') }) }, 'en'),
    ).toEqual(stored);
    expect(
      renderNotificationText({ ...base, metadata: { i18n: { title: 'wallet.credit.title', body: 'wallet.credit.body', params: { amount: { amount: 'x', currency: 'EGP' }, balance: 1 } } } }, 'en'),
    ).toEqual(stored);
  });

  it('never throws, whatever the metadata', () => {
    const evil = { get i18n() { throw new Error('boom'); } };
    expect(renderNotificationText({ title: 'T', message: 'M', metadata: evil }, 'en')).toEqual({ title: 'T', body: 'M' });
  });

  it('renders nested status labels and money', () => {
    const n = {
      title: 'x',
      message: 'y',
      metadata: notificationI18n('order.statusChanged.title', 'order.statusChanged.body', {
        orderNumber: 'ORD-2',
        status: labelParam('orderStatus', 'DELIVERED'),
      }),
    };
    expect(renderNotificationText(n, 'en').body).toBe('Order ORD-2 is now: Delivered');

    const w = {
      title: 'x',
      message: 'y',
      metadata: notificationI18n('wallet.credit.title', 'wallet.credit.body', { amount: money(1500, 'EGP'), balance: money(2750.5, 'EGP') }),
    };
    expect(renderNotificationText(w, 'en').body).toBe('1,500 EGP was added to your wallet. Current balance: 2,750.5 EGP');
    expect(renderI18n(w.metadata.i18n, 'ar')!.body).toBe('تم إضافة 1,500 ج.م إلى محفظتك. الرصيد الحالي: 2,750.5 ج.م');
  });

  it('labelParam keeps an unknown status as the raw code', () => {
    expect(labelParam('orderStatus', 'SHIPPED')).toEqual({ key: 'orderStatus.SHIPPED' });
    expect(labelParam('orderStatus', 'WEIRD')).toBe('WEIRD');
  });

  it('notificationI18n drops null / undefined params', () => {
    expect(notificationI18n('subOrder.SHIPPED.title', 'subOrder.SHIPPED.body', { orderNumber: 'A', x: undefined, y: null })).toEqual({
      i18n: { title: 'subOrder.SHIPPED.title', body: 'subOrder.SHIPPED.body', params: { orderNumber: 'A' } },
    });
  });

  it('the project order body shows the raw code in Arabic and a label in English', () => {
    const spec = notificationI18n('projectOrder.title', 'projectOrder.body', {
      title: msg('projectOrder.status.SHIPPED'),
      orderNumber: 'PO-1',
      statusCode: 'SHIPPED',
      status: labelParam('orderStatus', 'SHIPPED'),
      reasonSuffix: '',
    }).i18n;
    expect(renderI18n(spec, 'ar')).toEqual({ title: 'تم شحن طلب المشروع', body: 'تم تحديث حالة طلب المشروع PO-1 إلى SHIPPED' });
    expect(renderI18n(spec, 'en')).toEqual({ title: 'Project order shipped', body: 'Project order PO-1 is now Shipped' });
  });

  it('every notification key has an English translation with the same placeholders', () => {
    const prefixes = ['currency.', 'orderStatus.', 'supportStatus.', 'order.', 'subOrder.', 'support.', 'wallet.', 'cabin.', 'projectOrder.', 'projectQuote.'];
    const names = (s: string) => Array.from(s.matchAll(/\{(\w+)\}/g), (m) => m[1]).sort();
    for (const key of Object.keys(ar) as (keyof typeof ar)[]) {
      if (!prefixes.some((p) => key.startsWith(p))) continue;
      expect(typeof en[key]).toBe('string');
      // projectOrder.body intentionally differs (raw code vs label).
      if (key === 'projectOrder.body') continue;
      expect([key, names(en[key]!)]).toEqual([key, names(ar[key])]);
    }
  });
});
