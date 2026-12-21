import { absoluteLink, formatEvent, packMessages, readTelegramConfig, rememberSent, type OwnerEvent } from './owner-alerts';

const TOKEN = '123456789:AAEhBOweik6ad9r_QXMENQjcrGbqCr4K-Pc';

describe('owner Telegram alerts', () => {
  it('needs a well-formed token and at least one numeric chat id', () => {
    expect(readTelegramConfig({ TELEGRAM_BOT_TOKEN: TOKEN, TELEGRAM_OWNER_CHAT_ID: '12345678, -100987654321' } as any)).toEqual({ token: TOKEN, chatIds: ['12345678', '-100987654321'] });
    expect(readTelegramConfig({ TELEGRAM_BOT_TOKEN: TOKEN } as any)).toBeNull();
    expect(readTelegramConfig({ TELEGRAM_BOT_TOKEN: 'nope', TELEGRAM_OWNER_CHAT_ID: '12345678' } as any)).toBeNull();
    expect(readTelegramConfig({ TELEGRAM_BOT_TOKEN: TOKEN, TELEGRAM_OWNER_CHAT_ID: '@me' } as any)).toBeNull();
  });

  it('formats an event with escaped HTML and an absolute admin link', () => {
    const e: OwnerEvent = { key: 'N:1', kind: 'ADMIN_NOTICE', at: new Date(), title: 'إيصال <جديد>', detail: 'a & b', link: absoluteLink('/dashboard/x', 'https://admin.montralift.com/') };
    expect(formatEvent(e)).toBe('⚠️ <b>إيصال &lt;جديد&gt;</b>\na &amp; b\n<a href="https://admin.montralift.com/dashboard/x">افتح</a>');
    expect(absoluteLink('javascript:alert(1)', 'https://admin.montralift.com')).toBeNull();
  });

  it('packs events oldest first under the size limit', () => {
    const ev = (i: number): OwnerEvent => ({ key: `U:${i}`, kind: 'SIGNUP', at: new Date(2026, 0, 1, 0, i), title: `t${i}`.padEnd(100, 'x') });
    const msgs = packMessages([ev(3), ev(1), ev(2)], 250);
    expect(msgs.length).toBe(3);
    expect(msgs[0]).toContain('t1');
    expect(packMessages([ev(1), ev(2)])).toHaveLength(1);
  });

  it('remembers sent keys, bounded', () => {
    expect(rememberSent(['a', 'b'], ['b', 'c'], 3)).toEqual(['a', 'b', 'c']);
    expect(rememberSent(['a', 'b', 'c'], ['d'], 3)).toEqual(['b', 'c', 'd']);
  });
});
