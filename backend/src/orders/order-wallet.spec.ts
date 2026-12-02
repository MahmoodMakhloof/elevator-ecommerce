import { orderWalletKeys, transferDue, walletSplit } from './order-wallet';

describe('walletSplit', () => {
  it('the wallet covers the whole hold', () => {
    expect(walletSplit(1000, 0, 1500)).toEqual({ walletDebit: 1000, remaining: 0, coversAll: true });
  });

  it('partial wallet + transfer for the rest', () => {
    expect(walletSplit(1000, 0, 300)).toEqual({ walletDebit: 300, remaining: 700, coversAll: false });
  });

  it('counts what the wallet already paid on this hold', () => {
    expect(walletSplit(1000, 300, 900)).toEqual({ walletDebit: 700, remaining: 0, coversAll: true });
  });

  it('a negative or empty balance pays nothing', () => {
    expect(walletSplit(1000, 0, -50).walletDebit).toBe(0);
    expect(walletSplit(1000, 0, 0)).toEqual({ walletDebit: 0, remaining: 1000, coversAll: false });
  });

  it('honours the customer cap', () => {
    expect(walletSplit(1000, 0, 5000, 250)).toEqual({ walletDebit: 250, remaining: 750, coversAll: false });
  });

  it('works with Decimal-like values and rounds to piastres', () => {
    const d = (v: number) => ({ toString: () => String(v) });
    expect(walletSplit(d(100.005), d(0), d(33.333))).toEqual({ walletDebit: 33.33, remaining: 66.68, coversAll: false });
  });
});

describe('orderWalletKeys / transferDue', () => {
  it('one debit key per (order, already paid) state; one refund key per order', () => {
    expect(orderWalletKeys.pay('order', 'o1', 0)).toBe('order-wallet-pay:o1:0.00');
    expect(orderWalletKeys.pay('cabin', 'c1', 300)).toBe('cabin-wallet-pay:c1:300.00');
    expect(orderWalletKeys.pay('order', 'o1', 0)).not.toBe(orderWalletKeys.pay('order', 'o1', 300));
    expect(orderWalletKeys.refund('order', 'o1')).toBe('order-wallet-refund:o1');
  });

  it('transfer still due after the wallet part, never negative', () => {
    expect(transferDue(1000, 300)).toBe(700);
    expect(transferDue(1000, 1200)).toBe(0);
  });
});
