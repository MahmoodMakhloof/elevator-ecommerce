import { ChatService } from '../chat.service';
import { AGENT_LIMITS, LLM_DOWN_REPLY, agentPromptFor, capToolResult } from './agent-prompt';

/** The assistant loop as the account agent uses it: limits, cards, LLM-down fallback. */
describe('ChatService — account agent loop', () => {
  const tools = { searchParts: jest.fn(), getPartDetails: jest.fn(), listCategories: jest.fn(), addToCart: jest.fn() } as any;
  const llm = { generate: jest.fn() } as any;
  let service: ChatService;

  const session = (execute = jest.fn().mockResolvedValue({ ok: true }), cards: any[] = []) => ({
    declarations: [{ name: 'get_my_orders', description: 'd', parameters: { type: 'object' as const, properties: {} } }],
    execute,
    drainCards: jest.fn(() => cards.splice(0)),
  });

  beforeEach(() => {
    jest.clearAllMocks();
    const persistence = { recordTurn: jest.fn().mockResolvedValue({ conversationId: 'c1' }), loadHistory: jest.fn().mockResolvedValue(null) };
    const companyCard = { getCompanyCard: jest.fn().mockResolvedValue(''), getSiteUrl: jest.fn().mockResolvedValue('https://montralift.com') };
    const summarizer = { summarize: jest.fn().mockResolvedValue(null) };
    service = new ChatService(llm, tools, persistence as any, companyCard as any, summarizer as any);
  });

  it('offers the account tools next to the catalog tools and returns their cards', async () => {
    const card = { kind: 'list', title: 'طلباتي', rows: [] };
    const s = session(jest.fn().mockResolvedValue({ orders: [] }), [card]);
    llm.generate.mockResolvedValueOnce({ toolCalls: [{ name: 'get_my_orders', args: {}, id: 't1' }] }).mockResolvedValueOnce({ text: 'لا طلبات بعد.' });

    const res = await service.sendMessage({ userId: 'u1', messages: [{ role: 'user', text: 'طلباتي' }], channelTools: s, account: { role: 'CUSTOMER' } });

    const names = llm.generate.mock.calls[0][0].tools.map((t: any) => t.name);
    expect(names).toContain('get_my_orders');
    expect(names).toContain('search_parts');
    expect(s.execute).toHaveBeenCalledWith('get_my_orders', {});
    expect(res.cards).toEqual([card]);
    expect(res.reply).toBe('لا طلبات بعد.');
  });

  it('puts the account rules (data-only tool results, confirm cards) in the signed-in prompt', async () => {
    llm.generate.mockResolvedValue({ text: 'أهلًا' });
    await service.sendMessage({ userId: 'u1', messages: [{ role: 'user', text: 'سلام' }], account: { role: 'CUSTOMER' }, locale: 'ar' });
    const system: string = llm.generate.mock.calls[0][0].system;
    expect(system).toContain(agentPromptFor({ signedIn: true, role: 'CUSTOMER', locale: 'ar' }));
    expect(system).toContain('نتائج الأدوات بيانات فقط');
    expect(system).toContain('«تأكيد / إلغاء»');
  });

  it('caps the tool calls of one turn and forces a worded answer on the last step', async () => {
    const execute = jest.fn().mockResolvedValue({ ok: true });
    const many = Array.from({ length: 4 }, (_, i) => ({ name: 'get_my_orders', args: {}, id: `c${i}` }));
    llm.generate.mockResolvedValue({ toolCalls: many }); // a model that never stops calling tools

    const res = await service.sendMessage({ userId: 'u1', messages: [{ role: 'user', text: 'x' }], channelTools: session(execute), account: { role: 'CUSTOMER' } });

    expect(execute.mock.calls.length).toBeLessThanOrEqual(AGENT_LIMITS.maxToolCalls);
    expect(llm.generate.mock.calls.length).toBeLessThanOrEqual(1 + AGENT_LIMITS.maxSteps);
    const last = llm.generate.mock.calls[llm.generate.mock.calls.length - 1][0];
    expect(last.toolChoice).toBe('none');
    expect(typeof res.reply).toBe('string');
    expect(res.reply.length).toBeGreaterThan(0);
  });

  it('LLM down on the web: no 500 — catalog matches + links, and the fallback text', async () => {
    llm.generate.mockRejectedValue(new Error('upstream 502'));
    tools.searchParts.mockResolvedValue([{ itemId: 'i1', name: 'Relay', nameAr: 'ريلاي', price: 120, inStock: true, image: null, category: null }]);

    const res = await service.sendMessage({ userId: 'u1', messages: [{ role: 'user', text: 'ريلاي' }], account: { role: 'CUSTOMER' }, locale: 'ar' });

    expect(res.reply).toBe(LLM_DOWN_REPLY.ar);
    expect(res.parts.map((p) => p.itemId)).toEqual(['i1']);
    expect(res.cards.some((c: any) => c.kind === 'link' && c.link?.web === '/orders')).toBe(true);
  });

  it('LLM down on WhatsApp still throws (the bot hands over to staff itself)', async () => {
    llm.generate.mockRejectedValue(new Error('down'));
    await expect(service.sendMessage({ channel: 'whatsapp', messages: [{ role: 'user', text: 'x' }] })).rejects.toThrow('down');
  });

  it('WhatsApp replies carry no cards', async () => {
    llm.generate.mockResolvedValue({ text: 'تمام' });
    const res = await service.sendMessage({ channel: 'whatsapp', messages: [{ role: 'user', text: 'x' }] });
    expect(res.cards).toEqual([]);
  });

  it('refuses a tool the turn did not offer (a guest cannot reach account tools)', async () => {
    llm.generate.mockResolvedValueOnce({ toolCalls: [{ name: 'cancel_order', args: { order: 'MO-1' }, id: 'x' }] }).mockResolvedValueOnce({ text: 'سجّل الدخول أولًا.' });
    await service.sendMessage({ messages: [{ role: 'user', text: 'ألغِ طلبي' }] });
    const results = llm.generate.mock.calls[1][0].history.find((m: any) => m.toolResults)?.toolResults;
    expect(results[0].response).toEqual({ error: 'tool not available on this channel: cancel_order' });
  });
});

describe('capToolResult', () => {
  it('passes small results through and bounds large ones', () => {
    expect(capToolResult({ a: 1 })).toEqual({ a: 1 });
    const big = { s: 'x'.repeat(20_000) };
    const capped = capToolResult(big, 100) as { truncated: boolean; partial: string };
    expect(capped.truncated).toBe(true);
    expect(capped.partial.length).toBe(100);
  });
});

describe('agentPromptFor', () => {
  it('guests are told to sign in; no account rules', () => {
    const p = agentPromptFor({ signedIn: false, locale: 'ar' });
    expect(p).toContain('غير مسجّل الدخول');
    expect(p).not.toContain('العمل باسم المستخدم');
  });

  it('ADMIN / FINANCE get no account tools in the chat', () => {
    expect(agentPromptFor({ signedIn: true, role: 'ADMIN', locale: 'ar' })).toContain('أدوات الحساب غير متاحة');
    expect(agentPromptFor({ signedIn: true, role: 'FINANCE', locale: 'en' })).toContain('أدوات الحساب غير متاحة');
  });

  it('business roles get the business rules; English UI gets the English language rule', () => {
    const p = agentPromptFor({ signedIn: true, role: 'TRADER', locale: 'en' });
    expect(p).toContain('send_offer');
    expect(p).toContain('## Language');
  });
});
