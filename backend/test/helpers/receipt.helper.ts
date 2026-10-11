import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { auth, TestActor } from './auth.helper';

/** The smallest buffer UploadService accepts as a PNG (magic bytes only). */
export const PNG_BYTES = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);

/**
 * Uploads a receipt as `actor` through the real route and returns the URL it
 * was issued. Receipts are only attachable by their uploader, so tests attach
 * what the same customer uploaded — exactly what the frontend does.
 */
export async function uploadReceipt(app: INestApplication, actor: TestActor): Promise<string> {
  const res = await request(app.getHttpServer())
    .post('/api/v1/upload/receipt')
    .set(auth(actor))
    .attach('file', PNG_BYTES, { filename: 'receipt.png', contentType: 'image/png' })
    .expect(201);
  return res.body.url as string;
}
