import { MEDIA_MAX_BYTES, WahaProvider, wahaFilePath } from './waha.provider';
import { readWhatsAppEnv } from '../whatsapp.env';

describe('WahaProvider', () => {
  const env = {
    ...readWhatsAppEnv({}),
    enabled: true,
    wahaUrl: 'http://waha:3000',
    apiKey: 'k3y',
    webhookSecret: 's3cret',
    webhookUrl: 'http://backend:4422/api/v1/whatsapp/webhook',
  };
  type Call = { url: string; init: any };
  let calls: Call[];
  let responses: Array<{ status: number; body?: unknown }>;
  let provider: WahaProvider;

  beforeEach(() => {
    calls = [];
    responses = [];
    provider = new WahaProvider(env);
    provider.fetchImpl = (async (url: any, init: any) => {
      calls.push({ url: String(url), init });
      const r = responses.shift() ?? { status: 200, body: {} };
      return {
        status: r.status,
        ok: r.status >= 200 && r.status < 300,
        text: async () => (r.body === undefined ? '' : JSON.stringify(r.body)),
      } as any;
    }) as any;
  });

  it('authenticates with X-Api-Key and never runs without one', async () => {
    responses.push({ status: 200, body: { name: 'default', status: 'WORKING', me: { id: '201000000000@c.us', pushName: 'Montra' } } });
    expect(await provider.getSession()).toEqual({
      status: 'WORKING',
      me: { id: '201000000000@c.us', pushName: 'Montra' },
    });
    expect(calls[0].url).toBe('http://waha:3000/api/sessions/default');
    expect(calls[0].init.headers['X-Api-Key']).toBe('k3y');

    const noKey = new WahaProvider({ ...env, apiKey: '' });
    await expect(noKey.getSession()).rejects.toThrow(/WAHA_API_KEY/);
  });

  it('reports a missing session as STOPPED', async () => {
    responses.push({ status: 404 });
    expect(await provider.getSession()).toEqual({ status: 'STOPPED', me: null });
  });

  it('creates the session with the signed webhook and ignore rules when it does not exist', async () => {
    responses.push({ status: 404 }, { status: 201, body: {} });
    await provider.ensureSession();
    expect(calls[1].url).toBe('http://waha:3000/api/sessions');
    expect(calls[1].init.method).toBe('POST');
    const sent = JSON.parse(calls[1].init.body);
    expect(sent).toEqual({
      name: 'default',
      start: true,
      config: {
        webhooks: [
          {
            url: env.webhookUrl,
            events: ['message', 'session.status'],
            hmac: { key: 's3cret' },
            retries: { policy: 'constant', delaySeconds: 2, attempts: 5 },
          },
        ],
        ignore: { status: true, groups: true, channels: true, broadcast: true },
        client: { deviceName: 'Montra' },
      },
    });
  });

  it('updates an existing session and starts it when stopped', async () => {
    responses.push(
      { status: 200, body: { status: 'STOPPED' } },
      { status: 200, body: {} },
      { status: 200, body: { status: 'STOPPED' } },
      { status: 201, body: {} },
    );
    await provider.ensureSession();
    expect(calls.map((c) => `${c.init.method} ${c.url.replace('http://waha:3000', '')}`)).toEqual([
      'GET /api/sessions/default',
      'PUT /api/sessions/default',
      'GET /api/sessions/default',
      'POST /api/sessions/default/start',
    ]);
  });

  it('refuses to create a session without a webhook secret', async () => {
    const p = new WahaProvider({ ...env, webhookSecret: '' });
    await expect(p.ensureSession()).rejects.toThrow(/WHATSAPP_WEBHOOK_SECRET/);
  });

  it('fetches the QR as JSON', async () => {
    responses.push({ status: 200, body: { mimetype: 'image/png', data: 'BASE64' } });
    expect(await provider.getQr()).toEqual({ mimetype: 'image/png', data: 'BASE64' });
    expect(calls[0].url).toBe('http://waha:3000/api/default/auth/qr');
    expect(calls[0].init.headers.Accept).toBe('application/json');
  });

  it('sends text and returns the provider message id', async () => {
    responses.push({ status: 201, body: { id: { _serialized: 'true_2011@c.us_X' } } });
    expect(await provider.sendText('2011@c.us', 'hi')).toEqual({ id: 'true_2011@c.us_X' });
    expect(JSON.parse(calls[0].init.body)).toEqual({ session: 'default', chatId: '2011@c.us', text: 'hi', linkPreview: false });
  });

  it('surfaces HTTP errors', async () => {
    responses.push({ status: 500, body: { error: 'x' } });
    await expect(provider.sendText('2011@c.us', 'hi')).rejects.toThrow(/500/);
  });

  it('resolves phones: directly for @c.us, via the LID API for @lid', async () => {
    expect(await provider.resolvePhone('201111111111@c.us')).toBe('201111111111');
    expect(calls).toHaveLength(0);
    responses.push({ status: 200, body: { lid: '123@lid', pn: '201222222222@c.us' } });
    expect(await provider.resolvePhone('123@lid')).toBe('201222222222');
    expect(calls[0].url).toBe(`http://waha:3000/api/default/lids/${encodeURIComponent('123@lid')}`);
    responses.push({ status: 200, body: { lid: '124@lid', pn: null } });
    expect(await provider.resolvePhone('124@lid')).toBeNull();
  });

  describe('downloadMedia', () => {
    const fileResponse = (status: number, bytes: Buffer, headers: Record<string, string> = {}) =>
      ({
        status,
        ok: status >= 200 && status < 300,
        headers: { get: (k: string) => headers[k.toLowerCase()] ?? null },
        arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length),
        text: async () => '',
      }) as any;
    let served: { status: number; bytes: Buffer; headers?: Record<string, string> };

    beforeEach(() => {
      served = { status: 200, bytes: Buffer.from([0xff, 0xd8, 0xff, 0xe0]) };
      provider.fetchImpl = (async (url: any, init: any) => {
        calls.push({ url: String(url), init });
        return fileResponse(served.status, served.bytes, served.headers);
      }) as any;
    });

    it('fetches the file from WAHA itself, whatever host the payload url names, with the API key', async () => {
      const r = await provider.downloadMedia('http://localhost:3000/api/files/default/3EB0ABC.jpeg');
      expect(r?.data).toEqual(served.bytes);
      expect(calls[0].url).toBe('http://waha:3000/api/files/default/3EB0ABC.jpeg');
      expect(calls[0].init.headers['X-Api-Key']).toBe('k3y');
    });

    it.each([
      ['another API path', 'http://waha:3000/api/sessions/default'],
      ['a traversal', 'http://waha:3000/api/files/../sessions/default'],
      ['an encoded traversal', 'http://waha:3000/api/files/%2e%2e/sessions'],
      ['garbage', 'not a url at all'],
    ])('refuses %s without any request', async (_label, url) => {
      expect(await provider.downloadMedia(url)).toBeNull();
      expect(calls).toHaveLength(0);
    });

    it('returns null for a file WAHA no longer has', async () => {
      served = { status: 404, bytes: Buffer.alloc(0) };
      expect(await provider.downloadMedia('http://waha:3000/api/files/default/x.jpeg')).toBeNull();
    });

    it('returns null for a file over the size cap, by header or by body', async () => {
      served = { status: 200, bytes: Buffer.alloc(4), headers: { 'content-length': String(MEDIA_MAX_BYTES + 1) } };
      expect(await provider.downloadMedia('http://waha:3000/api/files/default/x.jpeg')).toBeNull();
      served = { status: 200, bytes: Buffer.alloc(MEDIA_MAX_BYTES + 1) };
      expect(await provider.downloadMedia('http://waha:3000/api/files/default/x.jpeg')).toBeNull();
    });

    it('throws when WAHA fails, so the caller can tell it from a missing file', async () => {
      served = { status: 500, bytes: Buffer.alloc(0) };
      await expect(provider.downloadMedia('http://waha:3000/api/files/default/x.jpeg')).rejects.toThrow(/500/);
    });
  });

  it('wahaFilePath keeps only paths under /api/files/', () => {
    expect(wahaFilePath('http://localhost:3000/api/files/default/a_b-1.jpeg')).toBe('/api/files/default/a_b-1.jpeg');
    expect(wahaFilePath('/api/files/default/a.jpeg')).toBe('/api/files/default/a.jpeg');
    expect(wahaFilePath('http://waha:3000/api/files/default/a.jpeg?x=1')).toBe('/api/files/default/a.jpeg');
    expect(wahaFilePath('http://waha:3000/api/filesX/a.jpeg')).toBeNull();
    expect(wahaFilePath('')).toBeNull();
  });
});
