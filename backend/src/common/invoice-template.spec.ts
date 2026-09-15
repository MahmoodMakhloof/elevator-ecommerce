import { formatEGP } from './invoice-template';

/**
 * Amounts on every generated document (commission invoices, client invoices,
 * delivery notes, project-order invoices) are shown in whole pounds. Customer
 * prices are stored as whole pounds by the pricing engine, so a "75.00" was
 * only ever noise the owner asked to remove.
 */
describe('formatEGP', () => {
  it('shows whole pounds without piastres', () => {
    expect(formatEGP(75)).toBe('75 ج.م');
  });

  it('groups thousands', () => {
    expect(formatEGP(1575)).toBe('1,575 ج.م');
  });

  it('rounds a fractional amount to the nearest pound for display', () => {
    expect(formatEGP(22.5)).toBe('23 ج.م');
    expect(formatEGP(14.49)).toBe('14 ج.م');
  });

  it('treats a non-finite amount as zero instead of printing NaN', () => {
    expect(formatEGP(Number.NaN)).toBe('0 ج.م');
  });
});
