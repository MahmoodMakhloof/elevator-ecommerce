import { parseListLimit } from './orders.controller';

describe('parseListLimit (GET /orders?limit=)', () => {
  it.each([
    [undefined, undefined],
    ['', undefined],
    ['abc', undefined],
    ['0', undefined],
    ['-3', undefined],
    ['2.5', undefined],
    ['8', 8],
    ['200', 200],
    ['5000', 200],
  ])('%p → %p', (raw, expected) => {
    expect(parseListLimit(raw as string | undefined)).toBe(expected);
  });
});
