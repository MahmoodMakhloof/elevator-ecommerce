import { CHAT_MAX_TEXT, CHAT_NOTIFY_GAP_MS, adminMessageView, flaggedUsers, messageView, overRate, parseCookieHeader, prepareText, previewOf, sendRefusal, shouldNotify, threadSide } from './market-chat';

const parties = { customerId: 'cust', traderUserId: 'trader-user' };

describe('thread access', () => {
  it('only the two parties and admins have a side; a stranger has none', () => {
    expect(threadSide(parties, { id: 'cust' })).toBe('CUSTOMER');
    expect(threadSide(parties, { id: 'trader-user', role: 'TRADER' })).toBe('TRADER');
    expect(threadSide(parties, { id: 'boss', role: 'ADMIN' })).toBe('ADMIN');
    expect(threadSide(parties, { id: 'other', role: 'CUSTOMER' })).toBeNull();
    expect(threadSide(parties, { id: 'other-trader', role: 'TRADER' })).toBeNull();
  });
});

describe('send rules', () => {
  const ok = { side: 'CUSTOMER' as const, text: 'السعر ده نهائي؟', attachments: 0, chatEnabled: true, requestMode: 'MANAGED', requestStatus: 'OPEN' };
  it('allows a normal message', () => expect(sendRefusal(ok)).toBeNull());
  it('an admin only reads', () => expect(sendRefusal({ ...ok, side: 'ADMIN' })).toBe('ADMIN_READ_ONLY'));
  it('OPEN requests have no chat; the switch turns it off', () => {
    expect(sendRefusal({ ...ok, requestMode: 'OPEN' })).toBe('NOT_MANAGED');
    expect(sendRefusal({ ...ok, chatEnabled: false })).toBe('CHAT_OFF');
  });
  it('refuses a cancelled request, empty drafts, long text and too many photos', () => {
    expect(sendRefusal({ ...ok, requestStatus: 'CANCELLED' })).toBe('REQUEST_CLOSED');
    expect(sendRefusal({ ...ok, text: '   ' })).toBe('EMPTY');
    expect(sendRefusal({ ...ok, text: '', attachments: 1 })).toBeNull();
    expect(sendRefusal({ ...ok, text: 'ا'.repeat(CHAT_MAX_TEXT + 1) })).toBe('TOO_LONG');
    expect(sendRefusal({ ...ok, text: 'x', attachments: 4 })).toBe('TOO_MANY_ATTACHMENTS');
  });
  it('rate limit counts the last minute', () => {
    expect(overRate(19, 20)).toBe(false);
    expect(overRate(20, 20)).toBe(true);
  });
});

describe('message preparation', () => {
  it('masks contact details and keeps the original for the admin only', () => {
    const p = prepareText('كلمني على 01012345678 او واتساب');
    expect(p.masked).toBe(true);
    expect(p.body).not.toMatch(/0101/);
    expect(p.body).toContain('[محجوب]');
    expect(p.rawBody).toContain('01012345678');
    expect(p.kinds).toEqual(expect.arrayContaining(['phone', 'platform']));
  });

  it('sees through zero-width and bidi tricks', () => {
    const sneaky = '0​1​0​1​2​3​4​5​6​7​8';
    expect(prepareText(sneaky).masked).toBe(true);
    expect(prepareText(sneaky).body).not.toMatch(/\d{3}/);
  });

  it('leaves a normal negotiation untouched', () => {
    for (const s of ['السعر 4500 جنيه للقطعة', 'محتاج 3 قطع XAA26800 اصلي', 'التسليم بعد ٣ ايام ضمان 12 شهر']) {
      const p = prepareText(s);
      expect(p.masked).toBe(false);
      expect(p.body).toBe(s);
      expect(p.rawBody).toBeNull();
    }
  });

  it('preview shortens long text and names an image-only message', () => {
    expect(previewOf('', true, 'صورة')).toBe('صورة');
    expect(previewOf('a'.repeat(300), false, 'x').length).toBeLessThanOrEqual(120);
  });
});

describe('what each side reads', () => {
  const stored = { id: 'm1', threadId: 't1', senderRole: 'TRADER', senderUserId: 'trader-user', kind: 'TEXT', body: 'تمام [محجوب]', rawBody: 'تمام 01012345678', attachments: null, masked: true, createdAt: new Date() };
  it('a party never gets the original text or the sender id', () => {
    const v = JSON.stringify(messageView(stored));
    expect(v).not.toContain('01012345678');
    expect(v).not.toContain('trader-user');
  });
  it('an admin gets both', () => {
    const v = adminMessageView(stored);
    expect(v.rawBody).toContain('01012345678');
    expect(v.senderUserId).toBe('trader-user');
  });
});

describe('flags, notices, cookies', () => {
  it('flags users at or above the threshold, worst first', () => {
    const rows = [{ id: 'a', count: 2 }, { id: 'b', count: 5 }, { id: 'c', count: 3 }];
    expect(flaggedUsers(rows, 3).map((r) => r.id)).toEqual(['b', 'c']);
  });
  it('notifies on the first unread message or after the gap', () => {
    const now = new Date('2026-12-13T10:00:00Z');
    expect(shouldNotify(0, now, now)).toBe(true);
    expect(shouldNotify(2, new Date(now.getTime() - 60_000), now)).toBe(false);
    expect(shouldNotify(2, new Date(now.getTime() - CHAT_NOTIFY_GAP_MS - 1), now)).toBe(true);
  });
  it('parses a cookie header', () => {
    expect(parseCookieHeader('a=1; montra_access_token=abc%20d; b="x"')).toEqual({ a: '1', montra_access_token: 'abc d', b: 'x' });
    expect(parseCookieHeader(undefined)).toEqual({});
  });
});
