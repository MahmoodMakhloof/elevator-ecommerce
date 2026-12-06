import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { existsSync } from 'fs';
import { unlink } from 'fs/promises';
import { join } from 'path';
import { createTestApp, getPrisma } from '../helpers/app.factory';
import { createActor, auth, TestActor } from '../helpers/auth.helper';
import { truncateAll } from '../helpers/db.helper';

const P = '/api/v1';

// A 1x1 transparent PNG (real binary payload, not just text).
const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);

describe('Upload (e2e)', () => {
  let app: INestApplication;
  let customer: TestActor;
  const writtenFiles: string[] = [];

  beforeAll(async () => {
    app = await createTestApp();
    await truncateAll(getPrisma(app));
    customer = await createActor(app, 'CUSTOMER');
  });

  afterAll(async () => {
    // Remove files the suite wrote into <cwd>/uploads.
    await Promise.all(
      writtenFiles.map((f) => unlink(f).catch(() => undefined)),
    );
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  describe('POST /upload/image', () => {
    it('401: without token', async () => {
      await http()
        .post(`${P}/upload/image`)
        .attach('file', PNG_1X1, 'pixel.png')
        .expect(401);
    });

    it('400: authenticated but no file attached', async () => {
      const res = await http()
        .post(`${P}/upload/image`)
        .set(auth(customer))
        .expect(400);
      // Errors are localized now (Arabic by default): «لم يصل أي ملف» / "No file".
      expect(JSON.stringify(res.body)).toMatch(/no file|لم يصل أي ملف/i);
    });

    it('201: any authenticated user uploads an image; file is written to local disk', async () => {
      const res = await http()
        .post(`${P}/upload/image`)
        .set(auth(customer))
        .attach('file', PNG_1X1, 'pixel.png')
        .expect(201);

      // Register the file for cleanup BEFORE any assertion that could throw,
      // so afterAll always removes it even on assertion failure.
      const filename = res.body.url.split('/uploads/')[1];
      const filePath = join(process.cwd(), 'uploads', filename);
      writtenFiles.push(filePath);

      // URL contract: <backend-host>/uploads/<timestamp>-<hex>.png
      expect(res.body.url).toMatch(/\/uploads\/\d+-[0-9a-f]{12}\.png$/);

      // The service stores on local disk under <cwd>/uploads (Cloudinary is
      // not used by this service at all).
      expect(existsSync(filePath)).toBe(true);
    });

    // The bytes decide (pickers send image/jpg, octet-stream or no type at all);
    // the stored extension always comes from the detected format, never the name.
    it('201: extensionless name / octet-stream PNG is stored as .png', async () => {
      const res = await http()
        .post(`${P}/upload/image`)
        .set(auth(customer))
        .attach('file', PNG_1X1, 'no-extension')
        .expect(201);
      expect(res.body.url).toMatch(/\/uploads\/\d+-[0-9a-f]{12}\.png$/);
      writtenFiles.push(join(process.cwd(), 'uploads', res.body.url.split('/uploads/')[1]));
    });

    it('400: extensionless non-image bytes are rejected', async () => {
      await http()
        .post(`${P}/upload/image`)
        .set(auth(customer))
        .attach('file', Buffer.from('<html><script>alert(1)</script></html>'), 'no-extension')
        .expect(400);
    });

    it('400: a declared PDF is refused before the byte check', async () => {
      await http()
        .post(`${P}/upload/image`)
        .set(auth(customer))
        .attach('file', PNG_1X1, { filename: 'a.pdf', contentType: 'application/pdf' })
        .expect(400);
    });
  });
});
