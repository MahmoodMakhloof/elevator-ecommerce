import { GeminiService } from './gemini.service';

// Mock the SDK: GeminiService must call models.generateContent and read the result.
const generateContent = jest.fn();
jest.mock('@google/genai', () => ({
  GoogleGenAI: jest.fn().mockImplementation(() => ({ models: { generateContent } })),
}));

describe('GeminiService', () => {
  const config = { get: jest.fn((k: string) => (k === 'GEMINI_API_KEY' ? 'test-key' : 'gemini-2.5-flash')) };
  let service: GeminiService;

  beforeEach(() => {
    generateContent.mockReset();
    service = new GeminiService(config as any);
  });

  it('returns text when the model produces text', async () => {
    generateContent.mockResolvedValue({ text: 'أهلاً', functionCalls: undefined });
    const turn = await service.generate({ system: 's', history: [{ role: 'user', text: 'هاي' }], tools: [] });
    expect(turn).toEqual({ text: 'أهلاً' });
  });

  it('returns toolCalls when the model requests a function', async () => {
    generateContent.mockResolvedValue({
      text: undefined,
      functionCalls: [{ name: 'search_parts', args: { query: 'موتور' } }],
    });
    const turn = await service.generate({ system: 's', history: [{ role: 'user', text: 'عايز موتور' }], tools: [] });
    expect(turn.toolCalls).toEqual([{ name: 'search_parts', args: { query: 'موتور' }, id: undefined }]);
  });

  it('maps an image message to an inlineData part (with optional text)', async () => {
    generateContent.mockResolvedValue({ text: 'شفت الصورة', functionCalls: undefined });
    await service.generate({
      system: 's',
      history: [{ role: 'user', text: 'إيه القطعة دي؟', image: { mimeType: 'image/jpeg', data: 'BASE64DATA' } }],
      tools: [],
    });
    const contents = generateContent.mock.calls[0][0].contents;
    expect(contents[0]).toEqual({
      role: 'user',
      parts: [{ inlineData: { mimeType: 'image/jpeg', data: 'BASE64DATA' } }, { text: 'إيه القطعة دي؟' }],
    });
  });

  it('maps a model tool-call turn and a tool-result turn to functionCall/functionResponse parts', async () => {
    generateContent.mockResolvedValue({ text: 'ok', functionCalls: undefined });
    await service.generate({
      system: 's',
      history: [
        { role: 'user', text: 'عايز موتور' },
        { role: 'model', toolCalls: [{ name: 'search_parts', args: { query: 'موتور' }, id: 'fc1' }] },
        { role: 'user', toolResults: [{ name: 'search_parts', id: 'fc1', response: [{ itemId: 'i1' }] }] },
      ],
      tools: [],
    });
    const sent = generateContent.mock.calls[0][0];
    const contents = sent.contents;
    expect(contents[1]).toEqual({ role: 'model', parts: [{ functionCall: { name: 'search_parts', args: { query: 'موتور' }, id: 'fc1' } }] });
    expect(contents[2]).toEqual({ role: 'user', parts: [{ functionResponse: { name: 'search_parts', id: 'fc1', response: { result: [{ itemId: 'i1' }] } } }] });
  });
});
