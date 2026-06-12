import { BadRequestException, InternalServerErrorException } from '@nestjs/common';
import { UploadService } from './upload.service';

jest.mock('fs/promises', () => ({
  writeFile: jest.fn(),
  mkdir: jest.fn(),
}));

// eslint-disable-next-line @typescript-eslint/no-var-requires
const fs = require('fs/promises') as { writeFile: jest.Mock; mkdir: jest.Mock };

const file = (overrides: Partial<Express.Multer.File> = {}): Express.Multer.File =>
  ({
    originalname: 'photo.png',
    mimetype: 'image/png',
    buffer: Buffer.from('png-bytes'),
    ...overrides,
  }) as Express.Multer.File;

describe('UploadService', () => {
  let service: UploadService;
  const OLD_ENV = { ...process.env };

  beforeEach(() => {
    jest.clearAllMocks();
    fs.mkdir.mockResolvedValue(undefined);
    fs.writeFile.mockResolvedValue(undefined);
    service = new UploadService();
  });

  afterEach(() => {
    process.env = { ...OLD_ENV };
  });

  it('writes the buffer to <cwd>/uploads and returns a public URL with the mime-derived extension', async () => {
    process.env.BACKEND_URL = 'https://api.montralift.com';

    const url = await service.uploadImage(file());

    expect(fs.mkdir).toHaveBeenCalledWith(
      expect.stringContaining('uploads'),
      { recursive: true },
    );
    expect(fs.writeFile).toHaveBeenCalledTimes(1);
    const [writtenPath, writtenBuffer] = fs.writeFile.mock.calls[0];
    expect(writtenPath).toMatch(/uploads[\\/]\d+-[0-9a-f]{12}\.png$/);
    expect(writtenBuffer).toEqual(Buffer.from('png-bytes'));

    expect(url).toMatch(
      /^https:\/\/api\.montralift\.com\/uploads\/\d+-[0-9a-f]{12}\.png$/,
    );
  });

  it('falls back to localhost:<PORT> when BACKEND_URL is unset', async () => {
    delete process.env.BACKEND_URL;
    process.env.PORT = '5000';

    const url = await service.uploadImage(file());
    expect(url).toMatch(/^http:\/\/localhost:5000\/uploads\//);
  });

  it('derives the extension from the MIME type, ignoring a hostile originalname', async () => {
    process.env.BACKEND_URL = 'http://x';
    // Attacker tries to smuggle an .html extension; the stored file is .webp
    // because the extension comes from the validated mimetype, not the name.
    const url = await service.uploadImage(
      file({ originalname: 'evil.html', mimetype: 'image/webp' }),
    );
    expect(url).toMatch(/\.webp$/);
    expect(url).not.toMatch(/\.html$/);
  });

  it('rejects unsupported file types with BadRequestException (no .html/.svg uploads)', async () => {
    await expect(
      service.uploadImage(file({ originalname: 'x.html', mimetype: 'text/html' })),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.uploadImage(file({ originalname: 'x.svg', mimetype: 'image/svg+xml' })),
    ).rejects.toBeInstanceOf(BadRequestException);
    // Nothing is written to disk for a rejected type.
    expect(fs.writeFile).not.toHaveBeenCalled();
  });

  it('wraps unexpected disk failures in InternalServerErrorException', async () => {
    fs.writeFile.mockRejectedValue(new Error('disk full'));
    await expect(service.uploadImage(file())).rejects.toBeInstanceOf(
      InternalServerErrorException,
    );
  });

  it('a missing buffer is rejected as a BadRequestException (client error, not 500)', async () => {
    await expect(
      service.uploadImage({
        originalname: 'x.png',
        mimetype: 'image/png',
      } as Express.Multer.File),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
