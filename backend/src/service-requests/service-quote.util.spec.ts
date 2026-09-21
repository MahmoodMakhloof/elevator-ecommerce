import { computeServiceQuote } from './service-quote.util';

describe('computeServiceQuote', () => {
  const lines = [
    { description: 'ماكينة', quantity: 1, unitPrice: 40000 },
    { description: 'تركيب', quantity: 2, unitPrice: 5000.5 },
  ];

  it('sums lines, credits the inspection fee and computes the deposit', () => {
    const q = computeServiceQuote(lines, 1500, 30);
    expect(q.subtotal.toFixed(2)).toBe('50001.00');
    expect(q.inspectionCredit.toFixed(2)).toBe('1500.00');
    expect(q.total.toFixed(2)).toBe('48501.00');
    expect(q.depositAmount.toFixed(2)).toBe('14550.30');
    expect(q.lines[1].lineTotal).toBe('10001.00');
  });

  it('caps the credit at the subtotal so the total never goes negative', () => {
    const q = computeServiceQuote([{ description: 'x', quantity: 1, unitPrice: 300 }], 500, 30);
    expect(q.inspectionCredit.toFixed(2)).toBe('300.00');
    expect(q.total.toFixed(2)).toBe('0.00');
    expect(q.depositAmount.toFixed(2)).toBe('0.00');
  });

  it('rounds the deposit to 2 decimals', () => {
    const q = computeServiceQuote([{ description: 'x', quantity: 3, unitPrice: 333.33 }], 0, 33.33);
    expect(q.depositAmount.toFixed(2)).toBe('333.30');
  });

  it.each([
    [[], 0, 30, 'at least one line'],
    [[{ description: 'x', quantity: 0, unitPrice: 1 }], 0, 30, 'quantity'],
    [[{ description: 'x', quantity: 1, unitPrice: -1 }], 0, 30, 'price'],
    [[{ description: ' ', quantity: 1, unitPrice: 1 }], 0, 30, 'description'],
    [[{ description: 'x', quantity: 1, unitPrice: 1 }], 0, 101, 'deposit'],
    [[{ description: 'x', quantity: 1, unitPrice: 1 }], 0, -1, 'deposit'],
  ])('rejects invalid input %#', (l, fee, pct, msg) => {
    expect(() => computeServiceQuote(l as any, fee, pct)).toThrow(new RegExp(msg, 'i'));
  });
});
