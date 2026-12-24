import { ImageStudioService, pictureList } from './image-studio.service';

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(24)]);
const MAIN = 'https://media.montralift.com/uploads/1766000000000-aaaaaaaaaaaa.webp';
const NEW_URL = 'https://media.montralift.com/uploads/1766000000001-bbbbbbbbbbbb.webp';
const file = (b = PNG) => ({ buffer: b, mimetype: 'image/webp' }) as Express.Multer.File;

const httpOk = (body?: unknown) => ({
  ok: true,
  status: 200,
  text: () => Promise.resolve(JSON.stringify(body)),
  arrayBuffer: () => Promise.resolve(PNG.buffer.slice(PNG.byteOffset, PNG.byteOffset + PNG.length)),
});
const drawn = { data: [{ b64_json: PNG.toString('base64') }], usage: { cost: 0.01 } };

function make(opts: { key?: string; made?: number; same?: string[]; item?: any } = {}) {
  const item = opts.item === undefined ? { id: 'i1', name: 'Door lock', nameAr: 'كالون باب', brand: null, brandRef: { name: 'Prisma' }, category: { name: 'Doors' }, specifications: null, images: [MAIN] } : opts.item;
  const updates: any[] = [];
  const prisma: any = {
    activityLog: { count: jest.fn().mockResolvedValue(opts.made ?? 0) },
    item: {
      findUnique: jest.fn().mockResolvedValue(item),
      findMany: jest.fn().mockImplementation(({ where }) => Promise.resolve(where.id.in.map((id: string) => ({ id, images: [MAIN, `https://x/${id}.webp`] })))),
      update: jest.fn((a) => updates.push(a)),
    },
    category: { findUnique: jest.fn().mockResolvedValue({ id: 'c1', name: 'Doors', nameAr: 'الأبواب', image: MAIN, parent: null, children: [{ name: 'Locks' }] }) },
    $queryRaw: jest.fn().mockResolvedValue((opts.same ?? []).map((id) => ({ id }))),
    $transaction: jest.fn((all) => Promise.all(all)),
  };
  const uploads: any = { uploadStudioPicture: jest.fn().mockResolvedValue(NEW_URL) };
  const categories: any = { update: jest.fn().mockResolvedValue({}) };
  const logs: any = { create: jest.fn().mockResolvedValue({}) };
  const key = opts.key ?? 'sk-or-v1-test';
  const svc = new ImageStudioService(prisma, { get: (k: string) => (k === 'LLM_API_KEY' ? key : undefined) } as any, { config: { publicBaseUrl: 'https://media.montralift.com' } } as any, uploads, categories, logs);
  const calls: Array<{ url: string; body: any }> = [];
  const fetchImpl = jest.fn(async (url: any, init?: any) => {
    calls.push({ url: String(url), body: init?.body ? JSON.parse(init.body) : null });
    return httpOk(drawn) as any;
  });
  svc.fetchImpl = fetchImpl as any;
  return { svc, prisma, uploads, categories, logs, calls, fetchImpl, updates };
}

async function finished(svc: ImageStudioService, id: string) {
  for (let i = 0; i < 50; i++) {
    const j = svc.job('admin-1', id);
    if (j.status !== 'RUNNING') return j;
    await new Promise((r) => setTimeout(r, 2));
  }
  throw new Error('never finished');
}

describe('making a picture', () => {
  it('reads our photo, draws it again, removes the background, and logs what it cost', async () => {
    const { svc, calls, logs } = make();
    const { jobId } = await svc.start('admin-1', { kind: 'ITEM', id: 'i1', mode: 'STUDIO', referenceUrl: MAIN, note: 'من الأمام' });
    const j = await finished(svc, jobId);
    expect(j).toMatchObject({ status: 'DONE', costUsd: 0.02, error: null, picture: { mime: 'image/png' } });
    expect(calls.map((c) => c.body?.model ?? c.url)).toEqual([MAIN, 'meta/muse-image-2', 'recraft/remove-background']);
    expect(calls[1].body.prompt).toContain('كالون باب');
    expect(calls[1].body.prompt).toContain('من الأمام');
    expect(calls[1].body.input_references[0].image_url.url).toMatch(/^data:image\/png;base64,/);
    expect(logs.create).toHaveBeenCalledWith(expect.objectContaining({ action: 'picture_generated', entityId: 'i1', metadata: expect.objectContaining({ costUsd: 0.02, done: true }) }));
  });

  it('only removes the background when asked for the same photo', async () => {
    const { svc, calls } = make();
    const { jobId } = await svc.start('admin-1', { kind: 'ITEM', id: 'i1', mode: 'CUTOUT', referenceUrl: MAIN });
    expect((await finished(svc, jobId)).costUsd).toBe(0.01);
    expect(calls.map((c) => c.body?.model ?? c.url)).toEqual([MAIN, 'recraft/remove-background']);
    await expect(svc.start('admin-1', { kind: 'ITEM', id: 'i1', mode: 'CUTOUT' })).rejects.toThrow('اختر الصورة');
  });

  it('draws a category from its name when it has no photo', async () => {
    const { svc, calls } = make();
    const { jobId } = await svc.start('admin-1', { kind: 'CATEGORY', id: 'c1', mode: 'STUDIO' });
    await finished(svc, jobId);
    expect(calls[0].body.prompt).toContain('It holds: Locks.');
    expect(calls[0].body).not.toHaveProperty('input_references');
  });

  it('a failure says why, and a drawing that was paid for is still logged', async () => {
    const { svc, fetchImpl, logs } = make();
    fetchImpl
      .mockResolvedValueOnce(httpOk() as any)
      .mockResolvedValueOnce(httpOk(drawn) as any)
      .mockResolvedValueOnce({ ok: false, status: 402, text: () => Promise.resolve('{"error":{"code":402,"message":"Insufficient credits"}}') } as any);
    const { jobId } = await svc.start('admin-1', { kind: 'ITEM', id: 'i1', mode: 'STUDIO', referenceUrl: MAIN });
    const j = await finished(svc, jobId);
    expect(j).toMatchObject({ status: 'FAILED', step: 'CUTTING', picture: null, detail: 'Insufficient credits', costUsd: 0.01 });
    expect(j.error).toContain('رصيد OpenRouter');
    expect(logs.create).toHaveBeenCalledWith(expect.objectContaining({ metadata: expect.objectContaining({ done: false }) }));
  });

  it('is off without an OpenRouter key, and stops at the daily limit', async () => {
    const off = make({ key: 'sk-proj-x' });
    await expect(off.svc.start('admin-1', { kind: 'ITEM', id: 'i1', mode: 'STUDIO' })).rejects.toThrow('LLM_API_KEY');
    expect(await off.svc.status()).toMatchObject({ ready: false, model: null });
    const spent = make({ made: 300 });
    await expect(spent.svc.start('admin-1', { kind: 'ITEM', id: 'i1', mode: 'STUDIO' })).rejects.toThrow('الحد اليومي');
    expect((await spent.svc.status()).leftToday).toBe(0);
  });

  it('a picture is only for the admin who asked for it', async () => {
    const { svc } = make();
    const { jobId } = await svc.start('admin-1', { kind: 'CATEGORY', id: 'c1', mode: 'STUDIO' });
    expect(() => svc.job('admin-2', jobId)).toThrow('انتهت صلاحية');
    expect(() => svc.job('admin-1', 'nope')).toThrow('انتهت صلاحية');
  });

  it('never reads a link that is not one of our uploads', async () => {
    const { svc, calls } = make();
    for (const referenceUrl of ['http://169.254.169.254/latest', 'https://evil.example/uploads/a.png', 'https://media.montralift.com/uploads/../secret', 'file:///etc/passwd']) {
      await expect(svc.start('admin-1', { kind: 'ITEM', id: 'i1', mode: 'STUDIO', referenceUrl })).rejects.toThrow('اختر صورة');
    }
    expect(calls).toHaveLength(0);
  });

  it('passes on the link of an old picture hosted elsewhere, without reading it here', async () => {
    const old = 'https://old-shop.example/lock.jpg';
    const { svc, calls } = make({ item: { id: 'i1', name: 'Lock', images: [old], category: null, brandRef: null } });
    const { jobId } = await svc.start('admin-1', { kind: 'ITEM', id: 'i1', mode: 'CUTOUT', referenceUrl: old });
    await finished(svc, jobId);
    expect(calls).toHaveLength(1);
    expect(calls[0].body.input_references[0].image_url.url).toBe(old);
  });

  it('refuses a source that is not a picture, and a product that is gone', async () => {
    const { svc, fetchImpl } = make();
    fetchImpl.mockResolvedValueOnce({ ok: true, arrayBuffer: () => Promise.resolve(Buffer.from('<html>not a picture</html>')) } as any);
    await expect(svc.start('admin-1', { kind: 'ITEM', id: 'i1', mode: 'STUDIO', referenceUrl: MAIN })).rejects.toThrow('تعذّرت قراءة');
    await expect(make({ item: null }).svc.start('admin-1', { kind: 'ITEM', id: 'x', mode: 'STUDIO' })).rejects.toThrow('غير موجود');
  });
});

describe('saving an accepted picture', () => {
  it('puts it first and keeps the old one after it, or replaces it', async () => {
    const keep = make();
    expect(await keep.svc.save('admin-1', { kind: 'ITEM', id: 'i1', keepOld: true }, file(), file())).toEqual({
      url: NEW_URL,
      pictures: [NEW_URL, MAIN, 'https://x/i1.webp'],
      updated: 1,
    });
    expect(keep.updates[0].data).toEqual({ images: [NEW_URL, MAIN, 'https://x/i1.webp'], studioImage: NEW_URL });
    const swap = make();
    expect((await swap.svc.save('admin-1', { kind: 'ITEM', id: 'i1' }, file())).pictures).toEqual([NEW_URL, 'https://x/i1.webp']);
  });

  it('also sets it on the products that showed the same picture, only when asked', async () => {
    const all = make({ same: ['i2', 'i3'] });
    expect((await all.svc.status({ kind: 'ITEM', id: 'i1' })).sharedWith).toBe(2);
    expect((await all.svc.save('admin-1', { kind: 'ITEM', id: 'i1', applyToSame: true }, file())).updated).toBe(3);
    expect(all.updates.map((u) => u.where.id)).toEqual(['i1', 'i2', 'i3']);
    expect((await make({ same: ['i2'] }).svc.save('admin-1', { kind: 'ITEM', id: 'i1' }, file())).updated).toBe(1);
  });

  it('a category has one picture', async () => {
    const { svc, categories, prisma } = make();
    expect(await svc.save('admin-1', { kind: 'CATEGORY', id: 'c1' }, file())).toEqual({ url: NEW_URL, pictures: [NEW_URL], updated: 1 });
    expect(categories.update).toHaveBeenCalledWith('c1', { image: NEW_URL }, 'admin-1');
    expect(prisma.item.update).not.toHaveBeenCalled();
  });

  it('needs the picture itself', async () => {
    await expect(make().svc.save('admin-1', { kind: 'ITEM', id: 'i1' })).rejects.toThrow('لم تصل الصورة');
  });
});

it('pictureList keeps links only', () => {
  expect(pictureList(['a', '', null, 3, 'b'])).toEqual(['a', 'b']);
  expect(pictureList('a')).toEqual([]);
});
