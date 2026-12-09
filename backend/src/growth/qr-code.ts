import { randomInt } from 'crypto';

/** No 0/O/1/I/L so a printed sticker can be read back by eye. */
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const QR_CODE_LENGTH = 8;

export function newQrCode(): string {
  let s = '';
  for (let i = 0; i < QR_CODE_LENGTH; i++) s += ALPHABET[randomInt(ALPHABET.length)];
  return s;
}

/** The URL a sticker encodes: always the configured site, never a request header. */
export function qrUrl(siteUrl: string, code: string): string {
  return `${siteUrl.replace(/\/+$/, '')}/q/${encodeURIComponent(code)}`;
}

export function isQrCode(value: string): boolean {
  return /^[A-Za-z0-9]{4,16}$/.test(value);
}
