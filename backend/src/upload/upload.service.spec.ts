import { InternalServerErrorException } from '@nestjs/common';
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

  it('writes the buffer to <cwd>/uploads and returns a public URL preserving the extension', async () => {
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

  it('uses .bin extension when originalname is empty', async () => {
    process.env.BACKEND_URL = 'http://x';
    const url = await service.uploadImage(file({ originalname: '' }));
    expect(url).toMatch(/\.bin$/);
  });

  it('wraps disk failures in InternalServerErrorException', async () => {
    fs.writeFile.mockRejectedValue(new Error('disk full'));
    await expect(service.uploadImage(file())).rejects.toBeInstanceOf(
      InternalServerErrorException,
    );
  });

  it('a missing buffer also surfaces as InternalServerErrorException (caught and rewrapped)', async () => {
    // The service throws BadRequestException inside its own try block, then
    // catches and rewraps it — callers must pre-validate (the controller does).
    await expect(
      service.uploadImage({ originalname: 'x.png' } as Express.Multer.File),
    ).rejects.toBeInstanceOf(InternalServerErrorException);
  });
});
