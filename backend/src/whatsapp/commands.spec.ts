import {
  extractLinkCode,
  isOptOut,
  isHandoffRequest,
  normalizeDigits,
  isSupportedChat,
  formatLinkCode,
  generateLinkCode,
  LINK_CODE_ALPHABET,
} from './commands';

describe('normalizeDigits', () => {
  it('maps Arabic-Indic and Persian digits to ASCII', () => {
    expect(normalizeDigits('٤٨٢٩١٣')).toBe('482913');
    expect(normalizeDigits('۴۸۲')).toBe('482');
  });
});

describe('extractLinkCode', () => {
  it('finds MONTRA-<8 chars> anywhere in the text', () => {
    expect(extractLinkCode('تفعيل إشعارات مونترا MONTRA-K7QX4MPA')).toBe('K7QX4MPA');
  });
  it('is case-insensitive, returns the code upper-cased and tolerates a space instead of the dash', () => {
    expect(extractLinkCode('montra k7qx4mpa')).toBe('K7QX4MPA');
  });
  it('accepts Arabic-Indic digits inside the code', () => {
    expect(extractLinkCode('MONTRA-K7QX٤MPA')).toBe('K7QX4MPA');
  });
  it('rejects anything that is not exactly 8 code characters', () => {
    expect(extractLinkCode('MONTRA-K7QX4MP')).toBeNull();
    expect(extractLinkCode('MONTRA-K7QX4MPAB')).toBeNull();
    // the old 6-digit format is no longer a link code
    expect(extractLinkCode('MONTRA-482913')).toBeNull();
    expect(extractLinkCode('عايز موتور')).toBeNull();
    expect(extractLinkCode('')).toBeNull();
  });
  it('formats a code for display', () => {
    expect(formatLinkCode('K7QX4MPA')).toBe('MONTRA-K7QX4MPA');
  });
});

describe('generateLinkCode', () => {
  it('is 8 characters from the unambiguous alphabet (no 0/O/1/I/L)', () => {
    for (let i = 0; i < 500; i++) {
      const c = generateLinkCode();
      expect(c).toMatch(/^[A-Z2-9]{8}$/);
      expect(c).not.toMatch(/[01OIL]/);
      for (const ch of c) expect(LINK_CODE_ALPHABET).toContain(ch);
    }
  });
  it('round-trips through formatLinkCode/extractLinkCode', () => {
    const c = generateLinkCode();
    expect(extractLinkCode(`تفعيل ${formatLinkCode(c)}`)).toBe(c);
  });
  it('uses crypto randomness, not Math.random', () => {
    const spy = jest.spyOn(Math, 'random');
    generateLinkCode();
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });
});

describe('isOptOut', () => {
  it.each(['إيقاف', 'ايقاف', ' إيقاف ', 'STOP', 'stop', 'Stop.', 'إيقاف!'])('treats %p as opt-out', (t) => {
    expect(isOptOut(t)).toBe(true);
  });
  it.each(['stop the elevator please', 'عايز أوقف الطلب', 'إيقاف الموتور بيعمل صوت', ''])(
    'does not treat %p as opt-out',
    (t) => {
      expect(isOptOut(t)).toBe(false);
    },
  );
});

describe('isHandoffRequest', () => {
  it.each(['موظف', 'عايز أكلم موظف', 'خدمة العملاء لو سمحت', 'agent', 'I want a human'])('detects %p', (t) => {
    expect(isHandoffRequest(t)).toBe(true);
  });
  it.each(['عايز موتور', 'agents of change', 'humanity', ''])('ignores %p', (t) => {
    expect(isHandoffRequest(t)).toBe(false);
  });
});

describe('isSupportedChat', () => {
  it('accepts personal chats (@c.us) and LIDs (@lid)', () => {
    expect(isSupportedChat('201234567890@c.us')).toBe(true);
    expect(isSupportedChat('123456789012345@lid')).toBe(true);
  });
  it('rejects groups, status, channels and broadcasts', () => {
    expect(isSupportedChat('120363@g.us')).toBe(false);
    expect(isSupportedChat('status@broadcast')).toBe(false);
    expect(isSupportedChat('1203@newsletter')).toBe(false);
    expect(isSupportedChat('')).toBe(false);
    expect(isSupportedChat(undefined)).toBe(false);
  });
});
