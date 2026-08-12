import { parseBooleanish } from './boolean.util';

describe('parseBooleanish', () => {
  it('passes real booleans through', () => {
    expect(parseBooleanish(true)).toBe(true);
    expect(parseBooleanish(false)).toBe(false);
  });

  it('treats missing values as "not supplied"', () => {
    expect(parseBooleanish(undefined)).toBeUndefined();
    expect(parseBooleanish(null)).toBeUndefined();
    expect(parseBooleanish('')).toBeUndefined();
  });

  it.each(['true', 'TRUE', ' True ', '1', 'yes', 'y', 'نعم'])(
    'reads %p as true',
    (input) => {
      expect(parseBooleanish(input)).toBe(true);
    },
  );

  // The regression this helper exists for: the global pipe's implicit
  // conversion turns every one of these into `true`.
  it.each(['false', 'FALSE', ' False ', '0', 'no', 'n', 'لا'])(
    'reads %p as false',
    (input) => {
      expect(parseBooleanish(input)).toBe(false);
    },
  );

  it('reads numeric 1 and 0', () => {
    expect(parseBooleanish(1)).toBe(true);
    expect(parseBooleanish(0)).toBe(false);
  });

  it('returns unrecognised values untouched so validation can reject them', () => {
    expect(parseBooleanish('maybe')).toBe('maybe');
    expect(parseBooleanish(5)).toBe(5);
    const obj = {};
    expect(parseBooleanish(obj)).toBe(obj);
  });
});
