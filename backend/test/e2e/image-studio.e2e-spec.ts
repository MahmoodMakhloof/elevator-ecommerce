import { INestApplication } from '@nestjs/common';
import { rm } from 'fs/promises';
import * as request from 'supertest';
import { ImageStudioService } from '../../src/image-studio/image-studio.service';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';
import { createItem } from '../helpers/fixtures';

const P = '/api/v1';
const S = `${P}/admin/image-studio`;
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64)]);

/** The picture studio end to end, with OpenRouter answered by a stub: start, wait, accept, and what the shop then shows. */
describe('Picture studio (e2e)', () => {
  let app: INestApplication;
  let admin: TestActor;
  let trader: TestActor;
  const http = () => request(app.getHttpServer());
  const calls: string[] = [];
  const saved: string[] = [];
  const key = process.env.LLM_API_KEY;

  beforeAll(async () => {
    process.env.LLM_API_KEY = 'sk-or-v1-test';
    app = await createTestApp();
    await truncateAll(getPrisma(app));
    admin = await createActor(app, 'ADMIN');
    trader = await createActor(app, 'TRADER');
    app.get(ImageStudioService).fetchImpl = (async (url: any, init?: any) => {
      calls.push(init?.body ? JSON.parse(init.body).model : String(url));
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ data: [{ b64_json: PNG.toString('base64') }], usage: { cost: 0.01 } }),
        arrayBuffer: async () => PNG.buffer.slice(PNG.byteOffset, PNG.byteOffset + PNG.length),
      };
    }) as any;
  });

  afterAll(async () => {
    if (key === undefined) delete process.env.LLM_API_KEY;
    else process.env.LLM_API_KEY = key;
    await Promise.all(saved.flatMap((n) => [`uploads/${n}`, `private-uploads/studio/${n}`]).map((p) => rm(p, { force: true })));
    await app.close();
  });

  it('is for admins only', async () => {
    await http().get(`${S}/status?kind=ITEM&id=x`).expect(401);
    await http().get(`${S}/status?kind=ITEM&id=x`).set(auth(trader)).expect(403);
    await http().post(`${S}/jobs`).set(auth(trader)).send({ kind: 'ITEM', id: 'x', mode: 'STUDIO' }).expect(403);
    await http().post(`${S}/pictures`).set(auth(trader)).expect(403);
  });

  it('makes a picture for a product and sets it on every product that shared the old one', async () => {
    const prisma = getPrisma(app);
    const upload = await http().post(`${P}/upload/image`).set(auth(admin)).attach('file', PNG, { filename: 'a.png', contentType: 'image/png' }).expect(201);
    saved.push(upload.body.url.split('/').pop());
    const old = upload.body.url as string;
    const a = await createItem(prisma, { name: 'Wire rope 8 mm', nameAr: 'واير 8 مم' });
    const b = await createItem(prisma, { name: 'Wire rope 10 mm', nameAr: 'واير 10 مم' });
    const c = await createItem(prisma, { name: 'Door lock', nameAr: 'كالون باب' });
    await prisma.item.updateMany({ where: { id: { in: [a.id, b.id] } }, data: { images: [old] } });

    const status = await http().get(`${S}/status?kind=ITEM&id=${a.id}`).set(auth(admin)).expect(200);
    expect(status.body).toMatchObject({ ready: true, model: 'meta/muse-image-2', sharedWith: 1, leftToday: 300 });

    const started = await http().post(`${S}/jobs`).set(auth(admin)).send({ kind: 'ITEM', id: a.id, mode: 'STUDIO', referenceUrl: old }).expect(202);
    let job: any;
    for (let i = 0; i < 50 && job?.status !== 'DONE'; i++) {
      await new Promise((r) => setTimeout(r, 20));
      job = (await http().get(`${S}/jobs/${started.body.jobId}`).set(auth(admin)).expect(200)).body;
    }
    expect(job).toMatchObject({ status: 'DONE', costUsd: 0.02, picture: { mime: 'image/png', base64: PNG.toString('base64') } });
    // The photo was read from inside the server, whatever its public address is.
    expect(calls).toEqual([expect.stringMatching(/^http:\/\/127\.0\.0\.1:\d+\/uploads\//), 'meta/muse-image-2', 'recraft/remove-background']);

    const done = await http()
      .post(`${S}/pictures`)
      .set(auth(admin))
      .field({ kind: 'ITEM', id: a.id, keepOld: 'true', applyToSame: 'true' })
      .attach('file', PNG, { filename: 'p.png', contentType: 'image/png' })
      .attach('clean', PNG, { filename: 'c.png', contentType: 'image/png' })
      .expect(201);
    saved.push(done.body.url.split('/').pop());
    expect(done.body).toMatchObject({ updated: 2, pictures: [done.body.url, old] });

    const items = await prisma.item.findMany({ where: { id: { in: [a.id, b.id, c.id] } } });
    expect(items.find((i) => i.id === b.id)).toMatchObject({ images: [done.body.url, old], studioImage: done.body.url });
    expect(items.find((i) => i.id === c.id)?.studioImage).toBeNull();

    // The table's filter: what still needs one.
    const names = async (pictures: string) => (await http().get(`${P}/items/search?pictures=${pictures}`).set(auth(admin)).expect(200)).body.data.map((i: any) => i.nameAr).sort();
    expect(await names('studio')).toEqual(['واير 10 مم', 'واير 8 مم']);
    expect(await names('plain')).toEqual(['كالون باب']);

    // Taking the picture off puts the product back among those without one; other edits do not.
    await http().patch(`${P}/items/${b.id}`).set(auth(admin)).send({ name: 'Wire rope 10mm' }).expect(200);
    expect(await names('studio')).toHaveLength(2);
    await http().patch(`${P}/items/${b.id}`).set(auth(admin)).send({ images: [old] }).expect(200);
    expect(await names('studio')).toEqual(['واير 8 مم']);
  });

  it('refuses a wrong target and someone else’s job', async () => {
    await http().post(`${S}/jobs`).set(auth(admin)).send({ kind: 'BRAND', id: 'x', mode: 'STUDIO' }).expect(400);
    await http().post(`${S}/jobs`).set(auth(admin)).send({ kind: 'ITEM', id: 'gone', mode: 'STUDIO' }).expect(404);
    await http().get(`${S}/jobs/nope`).set(auth(admin)).expect(404);
  });
});
