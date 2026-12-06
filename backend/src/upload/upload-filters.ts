import { BadRequestException } from '@nestjs/common';
import { isPlausibleImageDeclaration } from './upload.service';
import { localeFromHeader, t } from '../i18n/i18n';

/**
 * Early refusal of a declared non-image (text/html, PDFs…) before multer
 * buffers it. Image aliases ("image/jpg"), octet-stream and HEIC pass here:
 * UploadService decides from the bytes and explains HEIC in the user's
 * language. SVG is refused (it can carry script).
 */
export const imageFileFilter = (req: { headers?: Record<string, unknown> }, file: Express.Multer.File, cb: (err: Error | null, ok: boolean) => void) => {
  if (isPlausibleImageDeclaration(file.mimetype) && file.mimetype !== 'image/svg+xml') return cb(null, true);
  const locale = localeFromHeader(req?.headers?.['accept-language'] as string | undefined);
  cb(new BadRequestException(t(locale, 'upload.imageType')), false);
};
