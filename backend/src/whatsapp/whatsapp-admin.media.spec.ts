import { NotFoundException } from '@nestjs/common';
import { WhatsAppAdminService, toThreadMessage } from './whatsapp-admin.service';
import { signedWaMediaPath } from './wa-media';

process.env.JWT_SECRET = 'spec-secret-spec-secret-spec-secret-1234';
const ID = '3f2b8c1e-9d4a-4e6b-8a71-0c5d2e9f4b13';
const FILE = '1790000000000-aabbccddee01.jpg';

describe('inbox media', () => {
  it('the thread shows a signed link, never the stored file name', () => {
    const m: any = toThreadMessage({ id: ID, body: 'x', mediaFile: FILE, mediaKind: 'IMAGE', mediaMime: 'image/jpeg' });
    expect(m.media.kind).toBe('IMAGE');
    expect(m.media.url).toContain(`/admin/whatsapp/media/`);
    expect(m.media.url.endsWith(`/${ID}`)).toBe(true);
    expect(JSON.stringify(m)).not.toContain(FILE);
    expect(m.mediaFile).toBeUndefined();
    expect((toThreadMessage({ id: ID, mediaFile: null, mediaKind: null, mediaMime: null }) as any).media).toBeNull();
  });

  const svc = (row: unknown, storage: Record<string, unknown> = {}) =>
    new WhatsAppAdminService(
      { whatsAppMessage: { findUnique: jest.fn(async () => row) } } as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      { enabled: true } as any,
      { privateFile: jest.fn(async () => ({ kind: 'redirect', url: 'https://r2/x' })), exists: jest.fn(async () => true), ...storage } as any,
    );
  const link = () => {
    const m = /^\/admin\/whatsapp\/media\/(\d+)\/([A-Za-z0-9_-]+)\/(.+)$/.exec(signedWaMediaPath(ID))!;
    return { exp: m[1], sig: m[2] };
  };

  it('opens a file only from a valid signed link', async () => {
    const { exp, sig } = link();
    const s = svc({ mediaFile: FILE, mediaMime: 'image/jpeg', mediaKind: 'IMAGE' });
    expect((await s.openMedia(ID, exp, sig)).mime).toBe('image/jpeg');
    await expect(s.openMedia(ID, exp, sig.slice(0, -1) + (sig.endsWith('A') ? 'B' : 'A'))).rejects.toBeInstanceOf(NotFoundException);
    await expect(s.openMedia('9f2b8c1e-9d4a-4e6b-8a71-0c5d2e9f4b13', exp, sig)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('a message without a kept file, or with an unsafe stored name, is a 404', async () => {
    const { exp, sig } = link();
    await expect(svc({ mediaFile: null }).openMedia(ID, exp, sig)).rejects.toBeInstanceOf(NotFoundException);
    await expect(svc({ mediaFile: '../../x.jpg', mediaMime: 'image/jpeg' }).openMedia(ID, exp, sig)).rejects.toBeInstanceOf(NotFoundException);
  });
});
