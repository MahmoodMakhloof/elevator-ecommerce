/**
 * OWNER: agent "customer-store".
 * Payment receipts (order transfers, wallet top-ups) are uploaded to the
 * PRIVATE /upload/receipt endpoint — never the public image upload — after
 * compressing with the document preset so small text stays readable.
 */

import { compressImage, pickImages, storeApi, takePhoto } from '@montra/core';

export type ReceiptPick = { status: 'uploaded'; url: string; localUri: string } | { status: 'cancelled' } | { status: 'denied' };

export async function pickAndUploadReceipt(source: 'camera' | 'gallery'): Promise<ReceiptPick> {
  const res = source === 'camera' ? await takePhoto() : await pickImages(1);
  if (res.status !== 'picked') return res;
  const file = await compressImage(res.images[0], 'document');
  const { url } = await storeApi.uploadReceipt(file);
  return { status: 'uploaded', url, localUri: file.uri };
}
