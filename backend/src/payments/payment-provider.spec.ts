import { PAYMENT_PROVIDERS, resolvePaymentProvider } from './payment-provider';

describe('payment providers', () => {
  it('BANK_TRANSFER is the only registered method and the default', async () => {
    expect(Object.keys(PAYMENT_PROVIDERS)).toEqual(['BANK_TRANSFER']);
    const p = resolvePaymentProvider(undefined);
    expect(p.method).toBe('BANK_TRANSFER');
    expect(await p.startPayment({ orderId: 'o', orderNumber: 'N', amount: 10, currency: 'EGP' })).toEqual({ kind: 'HOLD' });
  });

  it('anything else is refused with the closed message', () => {
    expect(() => resolvePaymentProvider('CARD', 'closed')).toThrow('closed');
    expect(() => resolvePaymentProvider('CASH_ON_DELIVERY')).toThrow();
  });
});
