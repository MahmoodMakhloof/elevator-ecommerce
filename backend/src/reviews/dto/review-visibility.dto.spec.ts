import { ValidationPipe } from '@nestjs/common';
import { ReviewVisibilityDto } from './review-visibility.dto';

// Same options as the app-wide pipe (src/common/configure-app.ts).
const pipe = new ValidationPipe({
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
  transformOptions: { enableImplicitConversion: true },
});
const run = (body: unknown) =>
  pipe.transform(body, { type: 'body', metatype: ReviewVisibilityDto });

describe('ReviewVisibilityDto', () => {
  it('accepts real booleans', async () => {
    await expect(run({ isPublic: false })).resolves.toMatchObject({ isPublic: false });
    await expect(run({ isPublic: true })).resolves.toMatchObject({ isPublic: true });
  });

  it('rejects strings instead of coercing them to true', async () => {
    await expect(run({ isPublic: 'no' })).rejects.toBeDefined();
    await expect(run({ isPublic: 'false' })).rejects.toBeDefined();
  });
});
