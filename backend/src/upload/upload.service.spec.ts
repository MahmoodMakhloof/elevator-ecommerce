import { BadRequestException, InternalServerErrorException } from '@nestjs/common';
import { UploadService } from './upload.service';
import { StorageService } from '../storage/storage.service';

jest.mock('fs/promises', () => ({
  writeFile: jest.fn(),
  mkdir: jest.fn(),
  unlink: jest.fn(),
}));

// eslint-disable-next-line @typescript-eslint/no-var-requires
const fs = require('fs/promises') as { writeFile: jest.Mock; mkdir: jest.Mock; unlink: jest.Mock };

const UPLOADER = { id: 'u1', role: 'CUSTOMER' };

// Minimal magic-byte prefixes for the allowed image formats.
const MAGIC = {
  png: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  jpg: Buffer.from([0xff, 0xd8, 0xff, 0xe0]),
  gif: Buffer.from([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]),
  webp: Buffer.from([
    0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
  ]),
};

const file = (overrides: Partial<Express.Multer.File> = {}): Express.Multer.File =>
  ({
    originalname: 'photo.png',
    mimetype: 'image/png',
    buffer: MAGIC.png,
    ...overrides,
  }) as Express.Multer.File;

describe('UploadService', () => {
  let service: UploadService;
  let assets: { assertWithinQuota: jest.Mock; record: jest.Mock };
  const OLD_ENV = { ...process.env };

  beforeEach(() => {
    jest.clearAllMocks();
    fs.mkdir.mockResolvedValue(undefined);
    fs.writeFile.mockResolvedValue(undefined);
    fs.unlink.mockResolvedValue(undefined);
    assets = { assertWithinQuota: jest.fn(async () => undefined), record: jest.fn(async () => ({})) };
    service = new UploadService(assets as any, new StorageService());
  });

  afterEach(() => {
    process.env = { ...OLD_ENV };
  });

  it('writes the buffer to <cwd>/uploads and returns a public URL with the mime-derived extension', async () => {
    process.env.BACKEND_URL = 'https://api.montralift.com';

    const url = await service.uploadImage(file(), UPLOADER);

    expect(fs.mkdir).toHaveBeenCalledWith(
      expect.stringContaining('uploads'),
      { recursive: true },
    );
    expect(fs.writeFile).toHaveBeenCalledTimes(1);
    const [writtenPath, writtenBuffer] = fs.writeFile.mock.calls[0];
    expect(writtenPath).toMatch(/uploads[\\/]\d+-[0-9a-f]{12}\.png$/);
    expect(writtenBuffer).toEqual(MAGIC.png);

    expect(url).toMatch(
      /^https:\/\/api\.montralift\.com\/uploads\/\d+-[0-9a-f]{12}\.png$/,
    );
  });

  it('falls back to localhost:<PORT> when BACKEND_URL is unset', async () => {
    delete process.env.BACKEND_URL;
    process.env.PORT = '5000';

    const url = await service.uploadImage(file(), UPLOADER);
    expect(url).toMatch(/^http:\/\/localhost:5000\/uploads\//);
  });

  it('derives the extension from the MIME type, ignoring a hostile originalname', async () => {
    process.env.BACKEND_URL = 'http://x';
    // Attacker tries to smuggle an .html extension; the stored file is .webp
    // because the extension comes from the validated mimetype, not the name.
    const url = await service.uploadImage(
      file({ originalname: 'evil.html', mimetype: 'image/webp', buffer: MAGIC.webp }),
      UPLOADER,
    );
    expect(url).toMatch(/\.webp$/);
    expect(url).not.toMatch(/\.html$/);
  });

  it('rejects unsupported file types with BadRequestException (no .html/.svg uploads)', async () => {
    await expect(
      service.uploadImage(file({ originalname: 'x.html', mimetype: 'text/html' }), UPLOADER),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.uploadImage(file({ originalname: 'x.svg', mimetype: 'image/svg+xml' }), UPLOADER),
    ).rejects.toBeInstanceOf(BadRequestException);
    // Nothing is written to disk for a rejected type.
    expect(fs.writeFile).not.toHaveBeenCalled();
  });

  it('rejects a MIME/content mismatch (e.g. HTML buffer claiming to be PNG)', async () => {
    await expect(
      service.uploadImage(
        file({ mimetype: 'image/png', buffer: Buffer.from('<html></html>') }),
        UPLOADER,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(fs.writeFile).not.toHaveBeenCalled();
  });

  it('rejects an empty or too-short buffer', async () => {
    await expect(
      service.uploadImage(file({ buffer: Buffer.from([0x00]) }), UPLOADER),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects files larger than the 5 MB cap', async () => {
    const huge = Buffer.alloc(5 * 1024 * 1024 + 1);
    huge.set(MAGIC.png, 0);
    await expect(
      service.uploadImage(file({ buffer: huge }), UPLOADER),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(fs.writeFile).not.toHaveBeenCalled();
  });

  it('wraps unexpected disk failures in InternalServerErrorException', async () => {
    fs.writeFile.mockRejectedValue(new Error('disk full'));
    await expect(service.uploadImage(file(), UPLOADER)).rejects.toBeInstanceOf(
      InternalServerErrorException,
    );
  });

  it('a missing buffer is rejected as a BadRequestException (client error, not 500)', async () => {
    await expect(
      service.uploadImage({
        originalname: 'x.png',
        mimetype: 'image/png',
      } as Express.Multer.File, UPLOADER),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('records the uploader, size and content hash of every upload', async () => {
    process.env.BACKEND_URL = 'https://api.montralift.com';
    await service.uploadReceipt(file(), UPLOADER);
    expect(assets.assertWithinQuota).toHaveBeenCalledWith(UPLOADER, 'RECEIPT', MAGIC.png.length);
    expect(assets.record).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'RECEIPT', uploaderId: 'u1', mimeType: 'image/png', sizeBytes: MAGIC.png.length }),
    );
    expect(assets.record.mock.calls[0][0].sha256).toMatch(/^[0-9a-f]{64}$/);
  });

  it('issues receipt URLs on the canonical path even when API_PREFIX has a leading slash', async () => {
    process.env.BACKEND_URL = 'https://api.montralift.com';
    process.env.API_PREFIX = '/api/v1';
    const url = await service.uploadReceipt(file(), UPLOADER);
    expect(url).toMatch(/^https:\/\/api\.montralift\.com\/api\/v1\/files\/receipts\/\d+-[0-9a-f]{12}\.png$/);
  });

  it('refuses an upload over quota before writing anything', async () => {
    assets.assertWithinQuota.mockRejectedValue(new BadRequestException('Upload storage limit reached for this account'));
    await expect(service.uploadReceipt(file(), UPLOADER)).rejects.toBeInstanceOf(BadRequestException);
    expect(fs.writeFile).not.toHaveBeenCalled();
  });

  it('removes the file again when its asset row cannot be written', async () => {
    assets.record.mockRejectedValue(new Error('db down'));
    await expect(service.uploadReceipt(file(), UPLOADER)).rejects.toBeInstanceOf(InternalServerErrorException);
    expect(fs.unlink).toHaveBeenCalledTimes(1);
  });
});
