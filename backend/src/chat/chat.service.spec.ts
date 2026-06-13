import { ChatService } from './chat.service';

describe('ChatService', () => {
  const tools = {
    searchParts: jest.fn(),
    getPartDetails: jest.fn(),
    listCategories: jest.fn(),
    addToCart: jest.fn(),
  } as any;
  const llm = { generate: jest.fn() } as any;
  let service: ChatService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new ChatService(llm, tools);
  });

  it('returns the final text directly when no tools are called', async () => {
    llm.generate.mockResolvedValue({ text: 'أهلاً بيك' });
    const res = await service.sendMessage({ userId: 'u1', messages: [{ role: 'user', text: 'سلام' }] });
    expect(res.reply).toBe('أهلاً بيك');
    expect(res.parts).toEqual([]);
    expect(res.actions).toEqual([]);
  });

  it('executes a search_parts tool call, collects parts, then returns text', async () => {
    const foundParts = [{ itemId: 'i1', name: 'Motor', nameAr: 'موتور', price: 9000, inStock: true, supplierId: 'tp1', image: null, category: 'محركات' }];
    tools.searchParts.mockResolvedValue(foundParts);
    llm.generate
      .mockResolvedValueOnce({ toolCalls: [{ name: 'search_parts', args: { query: 'موتور' } }] })
      .mockResolvedValueOnce({ text: 'لقيتلك موتور مناسب.' });

    const res = await service.sendMessage({ userId: 'u1', messages: [{ role: 'user', text: 'عايز موتور' }] });

    expect(tools.searchParts).toHaveBeenCalledWith({ query: 'موتور' });
    expect(res.reply).toBe('لقيتلك موتور مناسب.');
    expect(res.parts).toEqual(foundParts);
  });

  it('collects an add_to_cart action when the tool returns one', async () => {
    tools.addToCart.mockResolvedValue({
      ok: true, message: 'تمام',
      action: { type: 'add_to_cart', itemId: 'i1', supplierId: 'tp1', price: 9000, quantity: 1 },
    });
    llm.generate
      .mockResolvedValueOnce({ toolCalls: [{ name: 'add_to_cart', args: { itemId: 'i1' } }] })
      .mockResolvedValueOnce({ text: 'ضفتها للسلة.' });

    const res = await service.sendMessage({ userId: 'u1', messages: [{ role: 'user', text: 'ضيفها' }] });
    expect(res.actions).toEqual([{ type: 'add_to_cart', itemId: 'i1', supplierId: 'tp1', price: 9000, quantity: 1 }]);
  });

  it('stops after the max tool-iteration cap to avoid infinite loops', async () => {
    tools.searchParts.mockResolvedValue([]);
    llm.generate.mockResolvedValue({ toolCalls: [{ name: 'search_parts', args: { query: 'x' } }] }); // never returns text
    const res = await service.sendMessage({ userId: 'u1', messages: [{ role: 'user', text: 'x' }] });
    expect(llm.generate.mock.calls.length).toBeLessThanOrEqual(6); // 1 + MAX_ITERATIONS(5)
    expect(typeof res.reply).toBe('string');
  });

  it('replays the model tool-call turn into history before the tool results', async () => {
    tools.searchParts.mockResolvedValue([]);
    llm.generate
      .mockResolvedValueOnce({ toolCalls: [{ name: 'search_parts', args: { query: 'x' }, id: 'fc1' }] })
      .mockResolvedValueOnce({ text: 'تمام' });

    await service.sendMessage({ userId: 'u1', messages: [{ role: 'user', text: 'x' }] });

    const secondCallHistory = llm.generate.mock.calls[1][0].history;
    // Expect: user(text) -> model(toolCalls) -> user(toolResults)
    expect(secondCallHistory[1]).toMatchObject({ role: 'model', toolCalls: [{ name: 'search_parts', id: 'fc1' }] });
    expect(secondCallHistory[2]).toMatchObject({ role: 'user', toolResults: [{ name: 'search_parts', id: 'fc1' }] });
  });

  it('forwards an attached image to the LLM', async () => {
    llm.generate.mockResolvedValue({ text: 'ok' });
    await service.sendMessage({ userId: 'u1', messages: [{ role: 'user', text: '', image: { mimeType: 'image/png', data: 'X' } }] });
    const history = llm.generate.mock.calls[0][0].history;
    expect(history[0].image).toEqual({ mimeType: 'image/png', data: 'X' });
  });

  it('collects get_part_details results into parts', async () => {
    const detail = { itemId: 'i9', name: 'Gear', nameAr: 'ترس', price: 500, inStock: true, supplierId: 'tp1', image: null, category: 'محركات' };
    tools.getPartDetails.mockResolvedValue(detail);
    llm.generate
      .mockResolvedValueOnce({ toolCalls: [{ name: 'get_part_details', args: { itemId: 'i9' }, id: 'fc2' }] })
      .mockResolvedValueOnce({ text: 'دي تفاصيل الترس.' });

    const res = await service.sendMessage({ userId: 'u1', messages: [{ role: 'user', text: 'تفاصيل' }] });
    expect(res.parts).toContainEqual(detail);
  });
});
