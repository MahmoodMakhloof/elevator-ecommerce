import { BadRequestException } from '@nestjs/common';
import { UploadService, detectAudio, isHeic, isPlausibleImageDeclaration } from './upload.service';
import { imageFileFilter } from './upload-filters';

/** Storage double: public files answer the URL the local driver would. */
const storage = () => ({
  put: jest.fn(async (key: string) => `https://api.montralift.com/${key}`),
  delete: jest.fn(async () => undefined),
});

const pad = (head: number[] | Buffer, len = 64) => {
  const b = Buffer.alloc(len);
  Buffer.from(head as any).copy(b, 0);
  return b;
};
const ftyp = (brand: string) => pad(Buffer.concat([Buffer.from([0, 0, 0, 0x20]), Buffer.from('ftyp' + brand, 'latin1')]));

const JPEG = pad([0xff, 0xd8, 0xff, 0xe0]);
const PNG = pad([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const WEBP = pad(Buffer.from('RIFF\0\0\0\0WEBPVP8 ', 'latin1'));

const file = (buffer: Buffer, mimetype: string, originalname = 'x') => ({ buffer, mimetype, originalname }) as Express.Multer.File;

describe('upload formats', () => {
  let service: UploadService;
  beforeEach(() => {
    service = new UploadService({ assertWithinQuota: jest.fn(async () => undefined), record: jest.fn(async () => ({})) } as any, storage() as any);
  });

  describe('images: the bytes decide', () => {
    it('accepts the app outputs (Android WebP, iOS JPEG)', async () => {
      await expect(service.uploadImage(file(WEBP, 'image/webp', 'photo-1.webp'), { id: 'u' })).resolves.toMatch(/^https:\/\/api\.montralift\.com\/uploads\/\d+-[a-f0-9]{12}\.webp$/);
      await expect(service.uploadImage(file(JPEG, 'image/jpeg', 'photo-1.jpg'), { id: 'u' })).resolves.toMatch(/\.jpg$/);
    });

    it('accepts "image/jpg", octet-stream and an empty type (stored by detected format)', async () => {
      await expect(service.uploadImage(file(JPEG, 'image/jpg'), { id: 'u' })).resolves.toMatch(/\.jpg$/);
      await expect(service.uploadImage(file(PNG, 'application/octet-stream'), { id: 'u' })).resolves.toMatch(/\.png$/);
      await expect(service.uploadImage(file(PNG, ''), { id: 'u' })).resolves.toMatch(/\.png$/);
    });

    it('a JPEG declared as PNG is stored as .jpg (extension never from the declaration)', async () => {
      await expect(service.uploadImage(file(JPEG, 'image/png', 'a.png'), { id: 'u' })).resolves.toMatch(/\.jpg$/);
    });

    it('refuses declared non-images and SVG', async () => {
      await expect(service.uploadImage(file(PNG, 'text/html'), { id: 'u' })).rejects.toBeInstanceOf(BadRequestException);
      await expect(service.uploadImage(file(PNG, 'image/svg+xml'), { id: 'u' })).rejects.toBeInstanceOf(BadRequestException);
    });

    it('explains HEIC in the uploader language', async () => {
      await expect(service.uploadImage(file(ftyp('heic'), 'image/heic'), { id: 'u', locale: 'en' })).rejects.toThrow('HEIC photos are not supported');
      await expect(service.uploadImage(file(ftyp('heic'), 'image/heic'), { id: 'u' })).rejects.toThrow('صور HEIC غير مدعومة');
    });

    it('size and empty-file messages are localized', async () => {
      const huge = Buffer.alloc(5 * 1024 * 1024 + 1);
      PNG.copy(huge);
      await expect(service.uploadImage(file(huge, 'image/png'), { id: 'u', locale: 'en' })).rejects.toThrow('larger than 5 MB');
      await expect(service.uploadImage(file(Buffer.alloc(0), 'image/png'), { id: 'u' })).rejects.toThrow('لم يصل أي ملف');
    });

    it('isPlausibleImageDeclaration', () => {
      expect(isPlausibleImageDeclaration('image/jpg')).toBe(true);
      expect(isPlausibleImageDeclaration('application/octet-stream')).toBe(true);
      expect(isPlausibleImageDeclaration(undefined)).toBe(true);
      expect(isPlausibleImageDeclaration('application/pdf')).toBe(false);
    });
  });

  describe('multer file filter', () => {
    const run = (mimetype: string, lang?: string) => {
      let result: { err: Error | null; ok: boolean } | null = null;
      imageFileFilter({ headers: lang ? { 'accept-language': lang } : {} }, { mimetype } as Express.Multer.File, (err, ok) => (result = { err, ok }));
      return result!;
    };
    it('lets image aliases, HEIC and octet-stream through to the byte check', () => {
      for (const m of ['image/jpeg', 'image/jpg', 'image/webp', 'image/heic', 'application/octet-stream']) expect(run(m).ok).toBe(true);
    });
    it('refuses PDFs and SVG with a localized message', () => {
      const r = run('application/pdf', 'en-US,en;q=0.9');
      expect(r.ok).toBe(false);
      expect(r.err?.message).toMatch('Unsupported image type');
      expect(run('image/svg+xml').ok).toBe(false);
    });
  });

  describe('voice notes', () => {
    it.each([
      ['expo-audio / iOS m4a', ftyp('M4A '), 'audio/mp4', 'm4a'],
      ['mp42 brand', ftyp('mp42'), 'audio/mp4', 'm4a'],
      ['Android 3GP', ftyp('3gp4'), 'audio/3gpp', '3gp'],
      ['Chrome WebM', pad([0x1a, 0x45, 0xdf, 0xa3]), 'audio/webm', 'webm'],
      ['Firefox Ogg', pad(Buffer.from('OggS', 'latin1')), 'audio/ogg', 'ogg'],
      ['raw AAC (ADTS)', pad([0xff, 0xf1, 0x50, 0x80]), 'audio/aac', 'aac'],
      ['MP3 (ID3)', pad(Buffer.from('ID3', 'latin1')), 'audio/mpeg', 'mp3'],
      ['MP3 frame', pad([0xff, 0xfb, 0x90, 0x00]), 'audio/mpeg', 'mp3'],
      ['WAV', pad(Buffer.from('RIFF\0\0\0\0WAVE', 'latin1')), 'audio/wav', 'wav'],
    ])('detects %s', (_name, bytes, mime, ext) => {
      expect(detectAudio(bytes as Buffer)).toEqual({ mime, ext });
    });

    it('refuses HEIC, images, text and short buffers', () => {
      expect(detectAudio(ftyp('heic'))).toBeNull();
      expect(detectAudio(JPEG)).toBeNull();
      expect(detectAudio(pad(Buffer.from('<html>', 'latin1')))).toBeNull();
      expect(detectAudio(Buffer.from([0x1a, 0x45]))).toBeNull();
      expect(isHeic(ftyp('mif1'))).toBe(true);
      expect(isHeic(ftyp('M4A '))).toBe(false);
    });

    it('stores an app recording whatever type it declares (audio/m4a, audio/mp4, octet-stream)', async () => {
      for (const declared of ['audio/m4a', 'audio/mp4', 'application/octet-stream']) {
        await expect(service.uploadVoiceNote(file(ftyp('M4A '), declared, 'voice.m4a'), { id: 'u' })).resolves.toMatch(
          /^https:\/\/api\.montralift\.com\/uploads\/voice\/\d+-[a-f0-9]{12}\.m4a$/,
        );
      }
    });

    it('3GP keeps its extension (storage key and market URL rules allow it)', async () => {
      await expect(service.uploadVoiceNote(file(ftyp('3gp5'), 'audio/3gpp'), { id: 'u' })).resolves.toMatch(/\/uploads\/voice\/\d+-[a-f0-9]{12}\.3gp$/);
    });

    it('unknown audio is refused in the uploader language', async () => {
      await expect(service.uploadVoiceNote(file(pad([1, 2, 3, 4]), 'audio/amr'), { id: 'u', locale: 'en' })).rejects.toThrow('Unsupported audio format');
      await expect(service.uploadVoiceNote(file(pad([1, 2, 3, 4]), 'audio/amr'), { id: 'u' })).rejects.toThrow('صيغة الصوت غير مدعومة');
    });
  });
});
