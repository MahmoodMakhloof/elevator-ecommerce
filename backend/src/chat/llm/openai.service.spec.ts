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

  it('defaults to OpenRouter + Qwen with the attribution headers for an OpenRouter key', async () => {
    mockedAxios.post.mockResolvedValue({ data: { choices: [{ message: { content: 'ok' } }] } } as any);
    const orConfig = { get: jest.fn((k: string) => (k === 'LLM_API_KEY' ? 'sk-or-v1-placeholder' : null)) };
    const svc = new OpenAiLlmService(orConfig as any);

    await svc.generate({ system: 's', history: [{ role: 'user', text: 'hi' }], tools: [{ name: 't', description: 'd', parameters: { type: 'object', properties: {} } }] });

    const [url, body, opts] = mockedAxios.post.mock.calls[0] as any[];
    expect(url).toBe('https://openrouter.ai/api/v1/chat/completions');
    expect(body.model).toBe('qwen/qwen3-30b-a3b-instruct-2507');
    expect(body.provider).toEqual({ require_parameters: true });
    expect(opts.headers['HTTP-Referer']).toBe('https://montralift.com');
    expect(opts.headers['X-Title']).toBe('Montra');
  });

  it('uses the vision model for a turn with a photo', async () => {
    mockedAxios.post.mockResolvedValue({ data: { choices: [{ message: { content: 'ok' } }] } } as any);
    const orConfig = { get: jest.fn((k: string) => (k === 'LLM_API_KEY' ? 'sk-or-v1-placeholder' : null)) };
    const svc = new OpenAiLlmService(orConfig as any);

    await svc.generate({ system: 's', history: [{ role: 'user', text: 'x', image: { mimeType: 'image/png', data: 'AA==' } }], tools: [] });

    expect((mockedAxios.post.mock.calls[0] as any[])[1].model).toBe('qwen/qwen3-vl-30b-a3b-instruct');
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
});
