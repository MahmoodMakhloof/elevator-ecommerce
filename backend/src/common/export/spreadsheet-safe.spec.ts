import { csvCell, formatNumberCell, guardFormula, sheetCell, toSafeCsv, unguardFormula } from './spreadsheet-safe';

describe('spreadsheet formula guard (security audit 2026-12-07)', () => {
  it.each(['=1+1', '+1', '-1+cmd|calc', '-5', '@SUM(A1)', '\t=1', '\r=1', '+201012345678'])('guards the string %j whatever follows', (v) => {
    expect(guardFormula(v)).toBe(`'${v}`);
  });

  it('leaves ordinary text alone', () => {
    expect(guardFormula('باب')).toBe('باب');
    expect(guardFormula('12 pcs')).toBe('12 pcs');
    expect(guardFormula(null)).toBe('');
  });

  it('numbers are formatted explicitly and keep their sign', () => {
    expect(csvCell(-5)).toBe('-5');
    expect(csvCell(1234.5)).toBe('1234.5');
    expect(csvCell(0.1 + 0.2)).toBe('0.3');
    expect(csvCell(NaN)).toBe('');
    expect(formatNumberCell(-0)).toBe('0');
    expect(formatNumberCell(1e21)).toBe('1000000000000000000000');
  });

  it('quotes per RFC 4180 after guarding', () => {
    expect(csvCell('=HYPERLINK("x")')).toBe('"\'=HYPERLINK(""x"")"');
    expect(csvCell(new Date('2026-12-07T00:00:00Z'))).toBe('2026-12-07T00:00:00.000Z');
  });

  it('builds a BOM-prefixed CSV', () => {
    expect(toSafeCsv(['a', 'b'], [['=1', 2]])).toBe('﻿a,b\r\n\'=1,2\r\n');
  });

  it('sheet cells: numbers stay numbers, text is guarded; import reverses the guard', () => {
    expect(sheetCell(3)).toBe(3);
    expect(sheetCell('-x')).toBe("'-x");
    expect(unguardFormula("'=x")).toBe('=x');
    expect(unguardFormula("'plain")).toBe("'plain");
  });
});
