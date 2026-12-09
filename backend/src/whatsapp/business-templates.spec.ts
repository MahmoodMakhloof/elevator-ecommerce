import { BUSINESS_TEMPLATES, businessTemplateFor, templateName, waMoney } from './business-templates';
import { WhatsAppBusinessTemplatesService } from './whatsapp-business-templates.service';

const NOW = new Date('2026-12-07T10:00:00Z');

describe('business WhatsApp templates', () => {
  it('maps a sub-order assignment, a cabin offer, a dues reminder and a partner approval', () => {
    expect(
      businessTemplateFor({ traderId: 't1', type: 'ORDER_CREATED', metadata: { subOrderId: 's1', i18n: { params: { orderNumber: 'ORD-9' } } } }, NOW),
    ).toEqual({ key: 'storeOrder', params: ['ORD-9'], buttonParam: 's1' });
    expect(
      businessTemplateFor({ traderId: 't1', type: 'ORDER_STATUS_CHANGED', metadata: { cabinOrderId: 'c1', orderNumber: 'CAB-1', offer: true, timeoutAt: '2026-12-08T10:00:00Z' } }, NOW),
    ).toEqual({ key: 'cabinOffer', params: ['CAB-1', '24'], buttonParam: 'c1' });
    expect(businessTemplateFor({ traderId: 't1', type: 'PAYMENT_RECEIVED', metadata: { kind: 'DUES_DUE', amount: 12500.5, currency: 'EGP' } })).toEqual({
      key: 'duesDue',
      params: ['12,500.5 ج.م'],
    });
    expect(businessTemplateFor({ traderId: 't1', type: 'SYSTEM_ALERT', metadata: { partnerApplicationId: 'pa', partnerApplicationReference: 'PA-AB2345' } })).toEqual({
      key: 'partnerApproved',
      params: ['PA-AB2345'],
    });
  });

  it('maps the plan-ending and founding-welcome notices', () => {
    expect(
      businessTemplateFor({ traderId: 't1', type: 'SYSTEM_ALERT', metadata: { kind: 'market.plan.expiring', i18n: { params: { days: '12', date: '2027-01-01' } } } }),
    ).toEqual({ key: 'planExpiring', params: ['12', '2027-01-01'] });
    expect(
      businessTemplateFor({ traderId: 't1', type: 'SYSTEM_ALERT', metadata: { kind: 'market.founding.welcome', i18n: { params: { months: '12' } } } }),
    ).toEqual({ key: 'traderWelcome', params: ['12'] });
    expect(businessTemplateFor({ traderId: 't1', type: 'SYSTEM_ALERT', metadata: { kind: 'market.plan.expiring' } })).toBeNull();
    expect(
      businessTemplateFor({
        traderId: 't1',
        type: 'SYSTEM_ALERT',
        metadata: { kind: 'market.monthly.report', i18n: { params: { month: '2026-11', received: '12', replied: '9', minutes: '14' } } },
      }),
    ).toEqual({ key: 'traderMonthly', params: ['2026-11', '12', '9', '14'] });
    expect(
      businessTemplateFor({
        traderId: 't1',
        type: 'SYSTEM_ALERT',
        metadata: { kind: 'market.monthly.report', i18n: { params: { month: '2026-11', received: '3', replied: '0', minutes: '—' } } },
      }),
    ).toEqual({ key: 'traderMonthly', params: ['2026-11', '3', '0', '—'] });
  });

  it('nothing for customers, unrelated notices or incomplete data', () => {
    expect(businessTemplateFor({ type: 'ORDER_CREATED', metadata: { subOrderId: 's1', orderNumber: 'X' } })).toBeNull();
    expect(businessTemplateFor({ traderId: 't1', type: 'SYSTEM_ALERT', link: '/dashboard/settings' })).toBeNull();
    expect(businessTemplateFor({ traderId: 't1', type: 'ORDER_CREATED', metadata: { subOrderId: 's1' } })).toBeNull();
    expect(businessTemplateFor({ traderId: 't1', metadata: { kind: 'DUES_DUE', amount: 0 } })).toBeNull();
  });

  it('a template is off until its env var names it; money uses Latin digits and ج.م', () => {
    expect(templateName('storeOrder', {})).toBeNull();
    expect(templateName('storeOrder', { [BUSINESS_TEMPLATES.storeOrder.envVar]: ' montra_store_order ' })).toBe('montra_store_order');
    expect(waMoney(1500, 'EGP')).toBe('1,500 ج.م');
    expect(waMoney(99.5, 'SAR')).toBe('99.5 SAR');
  });

  it('service: sends only when WhatsApp is enabled and the template is configured, to the business WhatsApp number', async () => {
    const prisma: any = {
      traderProfile: { findUnique: jest.fn(async (..._a: any[]) => ({ whatsappPhone: '+201001234567', phone: null, user: { loginPhone: null, locale: 'ar' } })) },
    };
    const wa = { sendTemplate: jest.fn(async (..._a: any[]) => ({ id: 'm1' })) };
    const n: any = { id: 'n1', traderId: 't1', type: 'ORDER_CREATED', title: 't', message: 'm', metadata: { subOrderId: 's1', orderNumber: 'ORD-1' } };
    const on = new WhatsAppBusinessTemplatesService(prisma, wa as any, { enabled: true } as any);
    expect(await on.handle(n, NOW, {})).toBeNull();
    expect(wa.sendTemplate).not.toHaveBeenCalled();
    expect(await on.handle(n, NOW, { WA_TPL_STORE_ORDER: 'montra_store_order' })).toBe('montra_store_order');
    expect(wa.sendTemplate.mock.calls[0][1]).toMatchObject({ name: 'montra_store_order', params: ['ORD-1'], buttonParam: 's1' });
    const off = new WhatsAppBusinessTemplatesService(prisma, wa as any, { enabled: false } as any);
    expect(await off.handle(n, NOW, { WA_TPL_STORE_ORDER: 'x' })).toBeNull();
  });
});
