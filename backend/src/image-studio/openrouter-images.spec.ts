import { IMAGES_URL, OpenRouterImages, PictureError, dataUrl, errorFor, pictureMime, resolveImageConfig } from './openrouter-images';

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(24)]);
const env = (e: Record<string, string>) => (k: string) => e[k];
const CFG = resolveImageConfig(env({ LLM_API_KEY: 'sk-or-v1-test' }))!;

const answer = (status: number, body: unknown) => ({
  ok: status < 400,
  status,
  text: () => Promise.resolve(typeof body === 'string' ? body : JSON.stringify(body)),
  arrayBuffer: () => Promise.resolve(PNG.buffer.slice(PNG.byteOffset, PNG.byteOffset + PNG.length)),
});
const good = { data: [{ b64_json: PNG.toString('base64'), media_type: 'image/png' }], usage: { cost: 0.01 } };

function client(...answers: any[]) {
  const fetchImpl = jest.fn();
  answers.forEach((a) => (a instanceof Error ? fetchImpl.mockRejectedValueOnce(a) : fetchImpl.mockResolvedValueOnce(a)));
  const pause = jest.fn().mockResolvedValue(undefined);
  const sent = (i: number) => JSON.parse(fetchImpl.mock.calls[i][1].body);
  return { images: new OpenRouterImages(CFG, fetchImpl as any, pause), fetchImpl, pause, sent };
}

describe('resolveImageConfig', () => {
  it('pays with the assistant key when it is an OpenRouter key', () => {
    expect(CFG).toMatchObject({ apiKey: 'sk-or-v1-test', model: 'meta/muse-image-2', cutoutModel: 'recraft/remove-background', resolution: '1K', timeoutMs: 120_000 });
    expect(resolveImageConfig(env({ OPENAI_API_KEY: 'k', OPENAI_API_URL: 'https://openrouter.ai/api/v1/chat/completions' }))).not.toBeNull();
  });
  it('is off without one', () => {
    expect(resolveImageConfig(env({}))).toBeNull();
    expect(resolveImageConfig(env({ LLM_API_KEY: 'sk-proj-openai' }))).toBeNull();
  });
  it('takes other models from the environment', () => {
    const c = resolveImageConfig(env({ LLM_API_KEY: 'sk-or-1', IMAGE_MODEL: 'x/y', IMAGE_CUTOUT_MODEL: 'a/b', IMAGE_RESOLUTION: '2K', IMAGE_TIMEOUT_MS: '1' }))!;
    expect(c).toMatchObject({ model: 'x/y', cutoutModel: 'a/b', resolution: '2K', timeoutMs: 120_000 });
  });
});

describe('OpenRouterImages', () => {
  it('sends the photo as a reference and returns the picture with its cost', async () => {
    const { images, fetchImpl, sent } = client(answer(200, good));
    const p = await images.draw('A lock', ['data:image/png;base64,AAAA']);
    expect(p).toMatchObject({ mime: 'image/png', costUsd: 0.01 });
    expect(p.bytes.equals(PNG)).toBe(true);
    expect(fetchImpl.mock.calls[0][0]).toBe(IMAGES_URL);
    expect(fetchImpl.mock.calls[0][1].headers.Authorization).toBe('Bearer sk-or-v1-test');
    expect(sent(0)).toEqual({
      model: 'meta/muse-image-2',
      prompt: 'A lock',
      input_references: [{ type: 'image_url', image_url: { url: 'data:image/png;base64,AAAA' } }],
      aspect_ratio: '1:1',
      resolution: '1K',
      output_format: 'png',
    });
  });

  it('leaves the references out when there is no photo', async () => {
    const { images, sent } = client(answer(200, good));
    await images.draw('A lock', []);
    expect(sent(0)).not.toHaveProperty('input_references');
  });

  it('removes the background with its own model and no settings', async () => {
    const { images, sent } = client(answer(200, good));
    await images.cutOut('data:image/png;base64,AAAA');
    expect(Object.keys(sent(0)).sort()).toEqual(['input_references', 'model', 'prompt']);
    expect(sent(0).model).toBe('recraft/remove-background');
  });

  it('repeats without the settings a provider refuses', async () => {
    const { images, sent } = client(answer(400, { error: { code: 400, message: 'resolution not supported' } }), answer(200, good));
    await images.draw('A lock', []);
    expect(Object.keys(sent(1)).sort()).toEqual(['model', 'prompt']);
  });

  it('tries once more after a busy or silent service, then gives up in Arabic', async () => {
    const busy = answer(502, '<html>bad gateway</html>');
    const again = client(busy, answer(200, good));
    await again.images.draw('A lock', []);
    expect(again.pause).toHaveBeenCalledTimes(1);

    const down = client(busy, busy);
    await expect(down.images.draw('A lock', [])).rejects.toThrow('لم يرد موديل الصور');
    const silent = client(new TypeError('fetch failed'), Object.assign(new Error('x'), { name: 'AbortError' }));
    await expect(silent.images.draw('A lock', [])).rejects.toMatchObject({ detail: 'timeout' });
  });

  it('never repeats a call that cannot work: no credit, a wrong key, a blocked model', async () => {
    for (const status of [401, 402, 403, 404]) {
      const { images, fetchImpl } = client(answer(status, { error: { code: status, message: 'nope' } }));
      await expect(images.draw('A lock', [])).rejects.toMatchObject({ detail: 'nope', retryable: false });
      expect(fetchImpl).toHaveBeenCalledTimes(1);
    }
  });

  it('reads an error hidden in a 200, and an answer without a picture', async () => {
    await expect(client(answer(200, { error: { code: 402, message: 'credits' } })).images.draw('x', [])).rejects.toThrow('رصيد OpenRouter');
    await expect(client(answer(200, { data: [] })).images.draw('x', [])).rejects.toThrow('لم يرجع الموديل صورة');
    await expect(client(answer(200, { data: [{ b64_json: Buffer.from('<svg/>'.repeat(9)).toString('base64') }] })).images.draw('x', [])).rejects.toBeInstanceOf(PictureError);
  });

  it('follows a signed link when the bytes are not inline', async () => {
    const { images, fetchImpl } = client(answer(200, { data: [{ url: 'https://storage.example/a.png' }] }), answer(200, ''));
    expect((await images.draw('x', [])).bytes.equals(PNG)).toBe(true);
    expect(fetchImpl.mock.calls[1][0]).toBe('https://storage.example/a.png');
  });
});

describe('helpers', () => {
  it('knows a picture by its bytes', () => {
    expect(pictureMime(PNG)).toBe('image/png');
    expect(pictureMime(Buffer.from([0xff, 0xd8, 0xff, ...Array(12).fill(0)]))).toBe('image/jpeg');
    expect(pictureMime(Buffer.from('RIFF0000WEBPVP8 '))).toBe('image/webp');
    expect(pictureMime(Buffer.from('GIF89a..........'))).toBeNull();
    expect(pictureMime(Buffer.alloc(3))).toBeNull();
  });
  it('writes data URLs and explains every status', () => {
    expect(dataUrl(Buffer.from('a'), 'image/png')).toBe('data:image/png;base64,YQ==');
    expect([400, 401, 402, 403, 404, 413, 429, 500].map((s) => errorFor(s, null).message).every((m) => /[ء-ي]/.test(m))).toBe(true);
  });
});
