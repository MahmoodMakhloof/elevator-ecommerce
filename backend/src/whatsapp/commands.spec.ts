import {
  extractLinkCode,
  isOptOut,
  isHandoffRequest,
  normalizeDigits,
  isSupportedChat,
  formatLinkCode,
} from './commands';

describe('normalizeDigits', () => {
  it('maps Arabic-Indic and Persian digits to ASCII', () => {
    expect(normalizeDigits('٤٨٢٩١٣')).toBe('482913');
    expect(normalizeDigits('۴۸۲')).toBe('482');
  });
});

describe('extractLinkCode', () => {
  it('finds MONTRA-<6 digits> anywhere in the text', () => {
    expect(extractLinkCode('تفعيل إشعارات مونترا MONTRA-482913')).toBe('482913');
  });
  it('is case-insensitive and tolerates a space instead of the dash', () => {
    expect(extractLinkCode('montra 482913')).toBe('482913');
  });
  it('accepts Arabic-Indic digits', () => {
    expect(extractLinkCode('MONTRA-٤٨٢٩١٣')).toBe('482913');
  });
  it('rejects anything that is not exactly 6 digits', () => {
    expect(extractLinkCode('MONTRA-12345')).toBeNull();
    expect(extractLinkCode('MONTRA-1234567')).toBeNull();
    expect(extractLinkCode('عايز موتور')).toBeNull();
    expect(extractLinkCode('')).toBeNull();
  });
  it('formats a code for display', () => {
    expect(formatLinkCode('482913')).toBe('MONTRA-482913');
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
