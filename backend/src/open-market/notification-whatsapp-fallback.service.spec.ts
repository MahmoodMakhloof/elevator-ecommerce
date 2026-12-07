import { NotificationWhatsAppFallbackService } from './notification-whatsapp-fallback.service';
import { whatsappFallback } from '../notifications/whatsapp-fallback';

describe('NotificationWhatsAppFallbackService', () => {
  let prisma: any;
  let whatsapp: any;
  let svc: NotificationWhatsAppFallbackService;
  const n = (meta: object) => ({ id: 'n1', userId: 'u1', title: 't', message: 'm', metadata: meta });

  beforeEach(() => {
    prisma = {
      deviceToken: { count: jest.fn().mockResolvedValue(0) },
      user: {
        findUnique: jest.fn().mockResolvedValue({
          loginPhone: '+201012345678', phone: null, locale: 'ar', isActive: true, anonymizedAt: null, role: 'CUSTOMER', whatsappNotify: false, whatsappChatId: null,
        }),
      },
    };
    whatsapp = { sendTemplate: jest.fn().mockResolvedValue({ id: 'w1' }) };
    svc = new NotificationWhatsAppFallbackService(prisma, whatsapp, { enabled: true } as any);
  });

  it('sends the template to a customer without a push device', async () => {
    const sent = await svc.handle(n(whatsappFallback('montra_payment_due', ['ORD-1', '100', 3], 'o1')));
    expect(sent).toBe(true);
    expect(whatsapp.sendTemplate).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ name: 'montra_payment_due', params: ['ORD-1', '100', '3'], buttonParam: 'o1', lang: 'ar' }),
    );
  });

  it('stays quiet when the app can reach the customer', async () => {
    prisma.deviceToken.count.mockResolvedValue(1);
    expect(await svc.handle(n(whatsappFallback('montra_payment_due', ['x'])))).toBe(false);
    expect(whatsapp.sendTemplate).not.toHaveBeenCalled();
  });

  it('skips customers who linked WhatsApp for order updates when asked to', async () => {
    prisma.user.findUnique.mockResolvedValue({
      loginPhone: '+201012345678', phone: null, locale: 'ar', isActive: true, anonymizedAt: null, role: 'CUSTOMER', whatsappNotify: true, whatsappChatId: '201012345678@c.us',
    });
    expect(await svc.handle(n(whatsappFallback('montra_order_update', ['x'], 'o1', { skipIfLinked: true })))).toBe(false);
  });

  it('does nothing when WhatsApp is disabled or the notice has no fallback', async () => {
    const off = new NotificationWhatsAppFallbackService(prisma, whatsapp, { enabled: false } as any);
    expect(await off.handle(n(whatsappFallback('montra_payment_due', ['x'])))).toBe(false);
    expect(await svc.handle(n({ orderId: 'o1' }))).toBe(false);
    expect(whatsapp.sendTemplate).not.toHaveBeenCalled();
  });
});
