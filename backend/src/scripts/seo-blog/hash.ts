import { createHash } from 'crypto';

export const contentHash = (html: string) =>
  createHash('sha256').update(html, 'utf8').digest('hex');
