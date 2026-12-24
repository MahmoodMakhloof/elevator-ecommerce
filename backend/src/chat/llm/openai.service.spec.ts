import { OpenAiLlmService } from './openai.service';
import axios from 'axios';

jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

describe('OpenAiLlmService', () => {
  const config = {
    get: jest.fn((k: string) => {
      if (k === 'OPENAI_API_KEY') return 'test-key';
      if (k === 'OPENAI_API_URL') return 'https://test.url';
      if (k === 'OPENAI_MODEL') return 'test-model';
      return null;
    }),
  };
  let service: OpenAiLlmService;

  beforeEach(() => {
    mockedAxios.post.mockReset();
    service = new OpenAiLlmService(config as any);
  });

  it('throws when no key is configured', () => {
    const emptyConfig = { get: jest.fn().mockReturnValue(null) };
    expect(() => new OpenAiLlmService(emptyConfig as any)).toThrow(
      'LLM_API_KEY (or OPENAI_API_KEY) is required',
    );
  });

  it('defaults to OpenRouter + Muse Ember with the attribution headers for an OpenRouter key', async () => {
    mockedAxios.post.mockResolvedValue({ data: { choices: [{ message: { content: 'ok' } }] } } as any);
    const orConfig = { get: jest.fn((k: string) => (k === 'LLM_API_KEY' ? 'sk-or-v1-placeholder' : null)) };
    const svc = new OpenAiLlmService(orConfig as any);

    await svc.generate({ system: 's', history: [{ role: 'user', text: 'hi' }], tools: [{ name: 't', description: 'd', parameters: { type: 'object', properties: {} } }] });

    const [url, body, opts] = mockedAxios.post.mock.calls[0] as any[];
    expect(url).toBe('https://openrouter.ai/api/v1/chat/completions');
    expect(body.model).toBe('meta/muse-ember-1.1');
    expect(body.provider).toEqual({ require_parameters: true });
    expect(opts.headers['HTTP-Referer']).toBe('https://montralift.com');
    expect(opts.headers['X-Title']).toBe('Montra');
  });

  it('reads a photo with the same model, or with LLM_VISION_MODEL when it is set', async () => {
    mockedAxios.post.mockResolvedValue({ data: { choices: [{ message: { content: 'ok' } }] } } as any);
    const photo = { system: 's', history: [{ role: 'user' as const, text: 'x', image: { mimeType: 'image/png', data: 'AA==' } }], tools: [] };
    for (const vision of [null, 'qwen/qwen3-vl-30b-a3b-instruct']) {
      const orConfig = { get: jest.fn((k: string) => (k === 'LLM_API_KEY' ? 'sk-or-v1-placeholder' : k === 'LLM_VISION_MODEL' ? vision : null)) };
      await new OpenAiLlmService(orConfig as any).generate(photo);
    }

    expect(mockedAxios.post.mock.calls.map((c: any[]) => c[1].model)).toEqual(['meta/muse-ember-1.1', 'qwen/qwen3-vl-30b-a3b-instruct']);
  });

  it('returns text and strips think tags', async () => {
    mockedAxios.post.mockResolvedValue({
      data: {
        choices: [
          {
            message: {
              content: '<think>Reasoning here</think>\n\nHello response',
            },
          },
        ],
      },
    } as any);

    const turn = await service.generate({
      system: 's',
      history: [{ role: 'user', text: 'hi' }],
      tools: [],
    });

    expect(turn).toEqual({ text: 'Hello response' });
    expect(mockedAxios.post).toHaveBeenCalledWith(
      'https://test.url',
      {
        model: 'test-model',
        messages: [
          { role: 'system', content: 's' },
          { role: 'user', content: 'hi' },
        ],
        max_tokens: 900,
      },
      {
        headers: {
          Authorization: 'Bearer test-key',
          'Content-Type': 'application/json',
        },
        timeout: 30_000,
      },
    );
  });

  it('returns toolCalls', async () => {
    mockedAxios.post.mockResolvedValue({
      data: {
        choices: [
          {
            message: {
              tool_calls: [
                {
                  id: 'call-1',
                  function: {
                    name: 'search_parts',
                    arguments: '{"query":"motor"}',
                  },
                },
              ],
            },
          },
        ],
      },
    } as any);

    const turn = await service.generate({
      system: 's',
      history: [{ role: 'user', text: 'find motor' }],
      tools: [],
    });

    expect(turn.toolCalls).toEqual([
      {
        id: 'call-1',
        name: 'search_parts',
        args: { query: 'motor' },
      },
    ]);
  });

  it('maps toolResults to tool role messages with tool_call_id', async () => {
    mockedAxios.post.mockResolvedValue({
      data: {
        choices: [
          {
            message: {
              content: 'Found it',
            },
          },
        ],
      },
    } as any);

    await service.generate({
      system: 's',
      history: [
        { role: 'user', text: 'find motor' },
        {
          role: 'model',
          toolCalls: [
            { name: 'search_parts', args: { query: 'motor' }, id: 'call-1' },
          ],
        },
        {
          role: 'user',
          toolResults: [
            {
              name: 'search_parts',
              id: 'call-1',
              response: { status: 'ok' },
            },
          ],
        },
      ],
      tools: [],
    });

    expect(mockedAxios.post).toHaveBeenCalledWith(
      'https://test.url',
      {
        model: 'test-model',
        messages: [
          { role: 'system', content: 's' },
          { role: 'user', content: 'find motor' },
          {
            role: 'assistant',
            content: null,
            tool_calls: [
              {
                id: 'call-1',
                type: 'function',
                function: {
                  name: 'search_parts',
                  arguments: '{"query":"motor"}',
                },
              },
            ],
          },
          {
            role: 'tool',
            tool_call_id: 'call-1',
            name: 'search_parts',
            content: '{"status":"ok"}',
          },
        ],
        max_tokens: 900,
      },
      {
        timeout: 30_000,
        headers: {
          Authorization: 'Bearer test-key',
          'Content-Type': 'application/json',
        },
      },
    );
  });

  it('makes the model call one tool when told to', async () => {
    mockedAxios.post.mockResolvedValue({ data: { choices: [{ message: { content: 'ok' } }] } } as any);
    const tools = [{ name: 'search_parts', description: 'd', parameters: { type: 'object', properties: {} } }];

    await service.generate({ system: 's', history: [{ role: 'user', text: 'hi' }], tools, toolChoice: { tool: 'search_parts' } });
    await service.generate({ system: 's', history: [{ role: 'user', text: 'hi' }], tools, toolChoice: 'none' });

    expect(mockedAxios.post.mock.calls[0][1]).toMatchObject({ tool_choice: { type: 'function', function: { name: 'search_parts' } } });
    expect(mockedAxios.post.mock.calls[1][1]).toMatchObject({ tool_choice: 'none' });
  });

  it('uses a per-call model override when one is given', async () => {
    mockedAxios.post.mockResolvedValue({ data: { choices: [{ message: { content: 'ok' } }] } } as any);

    await service.generate({ system: 's', history: [{ role: 'user', text: 'hi' }], tools: [], model: 'summary-model' });

    expect(mockedAxios.post.mock.calls[0][1]).toMatchObject({ model: 'summary-model' });
  });

  it('falls back to OPENAI_MODEL without an override', async () => {
    mockedAxios.post.mockResolvedValue({ data: { choices: [{ message: { content: 'ok' } }] } } as any);

    await service.generate({ system: 's', history: [{ role: 'user', text: 'hi' }], tools: [] });

    expect(mockedAxios.post.mock.calls[0][1]).toMatchObject({ model: 'test-model' });
  });

  describe('what each model family needs (OpenRouter)', () => {
    const ok = (message: object) => ({ data: { choices: [{ message }] } }) as any;
    const withModel = (model?: string) =>
      new OpenAiLlmService({ get: jest.fn((k: string) => (k === 'LLM_API_KEY' ? 'sk-or-v1-placeholder' : k === 'LLM_MODEL' ? model : null)) } as any);
    const ask = { system: 's', history: [{ role: 'user' as const, text: 'hi' }], tools: [] };
    const body = (n: number) => (mockedAxios.post.mock.calls[n] as any[])[1];

    it('Muse Ember thinks briefly and is sampled lower than its default', async () => {
      mockedAxios.post.mockResolvedValue(ok({ content: 'ok' }));
      await withModel().generate(ask);
      expect(body(0)).toMatchObject({ model: 'meta/muse-ember-1.1', reasoning: { effort: 'low' }, temperature: 0.6, max_tokens: 3300 });
    });

    it('Qwen is sampled low, with no thinking', async () => {
      mockedAxios.post.mockResolvedValue(ok({ content: 'ok' }));
      await withModel('qwen/qwen3-30b-a3b-instruct-2507').generate(ask);
      expect(body(0)).toMatchObject({ temperature: 0.3, max_tokens: 900 });
      expect(body(0).reasoning).toBeUndefined();
    });

    it('a Gemini 3 model thinks briefly, with room for it on top of the answer, and no temperature', async () => {
      mockedAxios.post.mockResolvedValue(ok({ content: 'ok' }));
      await withModel('google/gemini-3.8-flash').generate(ask);
      expect(body(0)).toMatchObject({ model: 'google/gemini-3.8-flash', reasoning: { effort: 'low' }, max_tokens: 3300 });
      expect(body(0).temperature).toBeUndefined();
    });

    it("keeps the model's reasoning_details and sends them back unchanged with its tool calls", async () => {
      const details = [{ type: 'reasoning.encrypted', id: 'call-1', data: 'opaque', index: 0 }];
      mockedAxios.post
        .mockResolvedValueOnce(ok({ reasoning_details: details, tool_calls: [{ id: 'call-1', function: { name: 'search_parts', arguments: '{}' } }] }))
        .mockResolvedValueOnce(ok({ content: 'ok' }));
      const svc = withModel('google/gemini-3.8-flash');
      const turn = await svc.generate(ask);
      expect(turn.reasoning).toEqual({ model: 'google/gemini-3.8-flash', details });

      await svc.generate({ ...ask, history: [...ask.history, { role: 'model', toolCalls: turn.toolCalls, reasoning: turn.reasoning }, { role: 'user', toolResults: [{ name: 'search_parts', id: 'call-1', response: [] }] }] });
      expect(body(1).messages[2]).toMatchObject({ role: 'assistant', reasoning_details: details });
    });

    it('the spare model answers when the chosen one is refused, without the other one\'s notes', async () => {
      mockedAxios.post.mockRejectedValueOnce({ response: { status: 404 } }).mockResolvedValueOnce(ok({ content: 'ok' }));
      const history = [...ask.history, { role: 'model' as const, toolCalls: [{ id: 'c', name: 't', args: {} }], reasoning: { model: 'google/gemini-3.8-flash', details: [1] } }];
      await expect(withModel('google/gemini-3.8-flash').generate({ ...ask, history })).resolves.toEqual({ text: 'ok', spare: true });
      expect(body(1).model).toBe('openai/gpt-6-luna');
      expect(body(1).messages[2].reasoning_details).toBeUndefined();
    });

    it('a model that says nothing (its cap went on thinking) has not answered either', async () => {
      mockedAxios.post.mockResolvedValueOnce({ data: { choices: [{ finish_reason: 'length', message: { content: '' } }] } } as any).mockResolvedValueOnce(ok({ content: 'ok' }));
      await expect(withModel().generate(ask)).resolves.toEqual({ text: 'ok', spare: true });
      expect([body(0).model, body(1).model]).toEqual(['meta/muse-ember-1.1', 'openai/gpt-6-luna']);
    });

    it('nor one that says the same words over and over', async () => {
      mockedAxios.post.mockResolvedValueOnce(ok({ content: `لقيت كارت كاس ${'بس '.repeat(300)}` })).mockResolvedValueOnce(ok({ content: 'ok' }));
      await expect(withModel().generate(ask)).resolves.toEqual({ text: 'ok', spare: true });
    });

    it('a wrong key is not a reason to try another model; when both are down the call fails', async () => {
      mockedAxios.post.mockRejectedValue({ response: { status: 401 } });
      await expect(withModel('google/gemini-3.8-flash').generate(ask)).rejects.toEqual({ response: { status: 401 } });
      expect(mockedAxios.post).toHaveBeenCalledTimes(1);

      mockedAxios.post.mockReset();
      mockedAxios.post.mockRejectedValue({ response: { status: 503 } });
      await expect(withModel('openai/gpt-6-luna').generate(ask)).rejects.toEqual({ response: { status: 503 } });
      expect(mockedAxios.post.mock.calls.map((c: any[]) => c[1].model)).toEqual(['openai/gpt-6-luna', 'meta/muse-ember-1.1']);
    });
  });
});
