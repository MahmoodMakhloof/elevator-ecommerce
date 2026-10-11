import { INestApplication } from '@nestjs/common';
import { SchedulerRegistry } from '@nestjs/schedule';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/common/configure-app';
import { PrismaService } from '../../src/prisma/prisma.service';
import { LlmGenerateParams, LlmService } from '../../src/chat/llm/llm.service';
import { truncateAll } from '../helpers/db.helper';

const P = '/api/v1';
const SUMMARY_TEXT = 'العميل بيدور على موتور باب لمصعد في الجيزة';

describe('Chat memory (e2e)', () => {
  let app: INestApplication;
  // The summarizer is the only caller that offers no tools.
  const generate = jest.fn(async (p: LlmGenerateParams) =>
    p.tools.length === 0 ? { text: SUMMARY_TEXT } : { text: 'تمام' },
  );

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(LlmService)
      .useValue({ generate })
      .compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    const scheduler = app.get(SchedulerRegistry, { strict: false });
    for (const [, job] of scheduler.getCronJobs()) job.stop();
    await truncateAll(app.get(PrismaService));
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => generate.mockClear());

  const http = () => request(app.getHttpServer());
  const turns = (n: number) =>
    Array.from({ length: n }, (_, i) => ({ role: i % 2 === 0 ? 'user' : 'model', text: `رسالة ${i + 1}` }));

  it('summarizes the overflow of a long guest conversation and returns the summary', async () => {
    // summary: null = the client takes part in the memory protocol (has no summary yet).
    const res = await http().post(`${P}/chat/message`).send({ messages: turns(17), summary: null }).expect(201);

    expect(res.body).toMatchObject({ reply: 'تمام', summary: SUMMARY_TEXT, summarizedCount: 9, recentProducts: [] });
    const [summaryCall, replyCall] = generate.mock.calls.map((c) => c[0]);
    expect(summaryCall.tools).toEqual([]);
    expect(replyCall.history).toHaveLength(8);
    expect(replyCall.system).toContain(SUMMARY_TEXT);
  });

  it('does not call the summarizer under the batch threshold', async () => {
    const res = await http().post(`${P}/chat/message`).send({ messages: turns(15), summary: null }).expect(201);

    expect(generate).toHaveBeenCalledTimes(1);
    expect(res.body).toMatchObject({ summary: null, summarizedCount: 0 });
  });

  it('carries a client summary into the prompt after the company card', async () => {
    const res = await http()
      .post(`${P}/chat/message`)
      .send({ messages: turns(3), summary: 'ملخص قديم من العميل' })
      .expect(201);

    const system: string = generate.mock.calls[0][0].system;
    expect(system.indexOf('موسوعة أنواع القطع')).toBeLessThan(system.indexOf('## بطاقة'));
    expect(system.indexOf('## بطاقة')).toBeLessThan(system.indexOf('ملخص قديم من العميل'));
    expect(res.body.summary).toBe('ملخص قديم من العميل');
  });

  it('rejects an oversized summary', async () => {
    await http().post(`${P}/chat/message`).send({ messages: turns(1), summary: 'ا'.repeat(1001) }).expect(400);
    expect(generate).not.toHaveBeenCalled();
  });

  it('rejects an oversized summary on the image endpoint too', async () => {
    // A full PNG signature, so the byte sniffer (detectImageMime) accepts the file
    // and the 400 below can only come from the summary check.
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d, 0x49, 0x48, 0x44, 0x52]);
    const res = await http()
      .post(`${P}/chat/image`)
      .field('summary', 'ا'.repeat(1001))
      .attach('image', png, { filename: 'p.png', contentType: 'image/png' })
      .expect(400);
    expect(JSON.stringify(res.body)).toContain('summary');
    expect(generate).not.toHaveBeenCalled();
  });

  it('applies the JSON turn contract to multipart image turns (caption cap, history shape)', async () => {
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d, 0x49, 0x48, 0x44, 0x52]);
    const before = await app.get(PrismaService).chatMessage.count();
    const oversized = await http()
      .post(`${P}/chat/image`)
      .field('text', 'ا'.repeat(2001))
      .attach('image', png, { filename: 'p.png', contentType: 'image/png' })
      .expect(400);
    expect(JSON.stringify(oversized.body)).toContain('text');
    await http()
      .post(`${P}/chat/image`)
      .field('text', 'x')
      .field('history', '{"role":"user","text":"a"}')
      .attach('image', png, { filename: 'p.png', contentType: 'image/png' })
      .expect(400);
    expect(generate).not.toHaveBeenCalled();
    expect(await app.get(PrismaService).chatMessage.count()).toBe(before);
  });
});
