import { TOOL_DECLARATIONS } from './tool-declarations';
import { WHATSAPP_TOOL_DECLARATIONS } from '../../whatsapp/whatsapp-bot-tools';
import { MARKET_CHAT_TOOL_DECLARATIONS, cleanCountry, cleanQuoteLines, confirmAllowed, draftUsable, pickByName } from './market-chat-tools';

describe('market chat tools', () => {
  it('never takes a user id, chat id or phone from the model', () => {
    expect(JSON.stringify(MARKET_CHAT_TOOL_DECLARATIONS)).not.toMatch(/userId|chatId|phone/);
    expect(MARKET_CHAT_TOOL_DECLARATIONS.map((t) => t.name)).toEqual([
      'prepare_quote_request',
      'confirm_quote_request',
      'prepare_technician_request',
      'confirm_technician_request',
      'get_my_requests',
    ]);
  });
  it('cleans lines', () => {
    expect(cleanQuoteLines([{ name: ' كارت تحكم ', quantity: '2' }, { name: 'x' }, { name: 'حبل', quantity: -3, brand: ' ' }])).toEqual([
      { name: 'كارت تحكم', quantity: 2, brand: undefined, partNumber: undefined, notes: undefined },
      { name: 'حبل', quantity: 1, brand: undefined, partNumber: undefined, notes: undefined },
    ]);
    expect(cleanQuoteLines('nope')).toEqual([]);
  });
  it('country from the model or the account', () => {
    expect(cleanCountry('sa')).toBe('SA');
    expect(cleanCountry(undefined, 'EG')).toBe('EG');
    expect(cleanCountry('Egypt')).toBeNull();
  });
  it('picks a category by name only when unambiguous', () => {
    const opts = [{ id: 'a', names: ['أبواب أوتوماتيك'] }, { id: 'b', names: ['كروت تحكم'] }, { id: 'c', names: ['كروت أبواب'] }];
    expect(pickByName('كروت تحكم', opts)?.id).toBe('b');
    expect(pickByName('كروت', opts)).toBeNull();
    expect(pickByName('', opts)).toBeNull();
  });
  it('drafts are per chat, once, 30 minutes', () => {
    const now = new Date('2026-12-01T10:00:00Z');
    const d = { chatId: 'c1', expiresAt: new Date('2026-12-01T10:20:00Z'), postedAt: null };
    expect(draftUsable(d, 'c1', now)).toBe('OK');
    expect(draftUsable(d, 'c2', now)).toBe('NOT_FOUND');
    expect(draftUsable({ ...d, postedAt: now }, 'c1', now)).toBe('POSTED');
    expect(draftUsable(d, 'c1', new Date('2026-12-01T10:30:00Z'))).toBe('EXPIRED');
  });
  it('confirms only after a new customer message (no prepare + confirm in one turn)', () => {
    const made = new Date('2026-12-01T10:00:00Z');
    expect(confirmAllowed(made, null)).toBe(false);
    expect(confirmAllowed(made, new Date('2026-12-01T09:59:59Z'))).toBe(false);
    expect(confirmAllowed(made, made)).toBe(false);
    expect(confirmAllowed(made, new Date('2026-12-01T10:00:30Z'))).toBe(true);
  });
  it('declares well-formed tools whose names do not clash with the other bot tools', () => {
    const all = [...TOOL_DECLARATIONS, ...WHATSAPP_TOOL_DECLARATIONS, ...MARKET_CHAT_TOOL_DECLARATIONS].map((d) => d.name);
    expect(new Set(all).size).toBe(all.length);
    for (const d of MARKET_CHAT_TOOL_DECLARATIONS) {
      expect(d.name).toMatch(/^[a-z_]+$/);
      expect(d.parameters.type).toBe('object');
      for (const r of d.parameters.required ?? []) expect(Object.keys(d.parameters.properties)).toContain(r);
    }
    // Every prepare_* has its confirm_* (nothing is posted from prepare).
    const names = MARKET_CHAT_TOOL_DECLARATIONS.map((d) => d.name);
    for (const n of names.filter((x) => x.startsWith('prepare_'))) expect(names).toContain(n.replace('prepare_', 'confirm_'));
  });
});
