import { Injectable, InternalServerErrorException, BadRequestException, HttpException } from "@nestjs/common";
import { writeFile, mkdir } from "fs/promises";
import { join } from "path";
import { randomBytes } from "crypto";

@Injectable()
export class UploadService {
  constructor() {}

  // Allow-list of raster image types only. Extensions are derived from this map
  // (NEVER from the attacker-controlled originalname), which prevents both
  // stored XSS via .html/.svg uploads served same-origin from /uploads and
  // path traversal through a crafted file extension. SVG is intentionally
  // excluded because it can carry executable script.
  private static readonly ALLOWED_IMAGE_TYPES: Record<string, string> = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "image/gif": "gif",
  };

  // 5 MB cap keeps storage predictable and rejects obviously oversized payloads.
  private static readonly MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;

  /**
   * Payment-receipt uploads (wallet top-ups, cabin deposits) contain bank
   * details and names — they must never land in the publicly served /uploads
   * tree. They are stored under private-uploads/ (outside the static root)
   * and served exclusively through the guarded FilesController route, which
   * checks ownership.
   */
  async uploadReceipt(file: Express.Multer.File) {
    return this.saveValidatedImage(file, {
      dir: join(process.cwd(), "private-uploads", "receipts"),
      urlPath: `${process.env.API_PREFIX || "api/v1"}/files/receipts`,
    });
  }

  async uploadImage(file: Express.Multer.File) {
    return this.saveValidatedImage(file, {
      dir: join(process.cwd(), "uploads"),
      urlPath: "uploads",
    });
  }

  private async saveValidatedImage(
    file: Express.Multer.File,
    target: { dir: string; urlPath: string },
  ) {
    try {
      // Validate file exists
      if (!file || !file.buffer) {
        throw new BadRequestException('No file provided or file has no buffer');
      }

      if (file.buffer.length > UploadService.MAX_FILE_SIZE_BYTES) {
        throw new BadRequestException(
          `File too large. Maximum size is ${UploadService.MAX_FILE_SIZE_BYTES / 1024 / 1024} MB.`
        );
      }

      const ext = UploadService.ALLOWED_IMAGE_TYPES[file.mimetype];
      if (!ext) {
        throw new BadRequestException(
          "Unsupported file type. Allowed: JPEG, PNG, WebP, GIF."
        );
      }

      const detectedMime = this.detectImageMimeFromBuffer(file.buffer);
      if (!detectedMime) {
        throw new BadRequestException(
          "Uploaded file content does not match a known image format."
        );
      }
      if (detectedMime !== file.mimetype) {
        throw new BadRequestException(
          `File content (${detectedMime}) does not match the declared MIME type (${file.mimetype}).`
        );
      }

      // ensure target directory exists
      await mkdir(target.dir, { recursive: true });

      // Random filename + extension derived from the validated MIME type.
      const filename = `${Date.now()}-${randomBytes(6).toString("hex")}.${ext}`;
      const filePath = join(target.dir, filename);

      // write file buffer to disk
      await writeFile(filePath, file.buffer);

      const backendHost =
        process.env.BACKEND_URL ||
        `http://localhost:${process.env.PORT || 4422}`;
      return `${backendHost}/${target.urlPath}/${filename}`;
    } catch (err) {
      // Preserve client errors (e.g. unsupported file type) instead of masking
      // them as a 500.
      if (err instanceof HttpException) {
        throw err;
      }
      console.error("Upload error:", err);
      throw new InternalServerErrorException("Failed to save uploaded file");
    }
  }

  /**
   * Detect the real image MIME type from magic bytes. This is the authoritative
   * check; the client-supplied mimetype must match before we ever write to disk.
   */
  private detectImageMimeFromBuffer(buffer: Buffer): string | null {
    // JPEG: FF D8 FF
    if (
      buffer.length >= 3 &&
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff
    ) {
      return "image/jpeg";
    }

    // PNG: 89 50 4E 47 0D 0A 1A 0A
    if (
      buffer.length >= 8 &&
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47 &&
      buffer[4] === 0x0d &&
      buffer[5] === 0x0a &&
      buffer[6] === 0x1a &&
      buffer[7] === 0x0a
    ) {
      return "image/png";
    }

    // GIF: "GIF87a" or "GIF89a"
    if (
      buffer.length >= 6 &&
      buffer[0] === 0x47 &&
      buffer[1] === 0x49 &&
      buffer[2] === 0x46 &&
      buffer[3] === 0x38 &&
      (buffer[4] === 0x37 || buffer[4] === 0x39) &&
      buffer[5] === 0x61
    ) {
      return "image/gif";
    }

    // WebP: RIFF....WEBP
    if (
      buffer.length >= 12 &&
      buffer[0] === 0x52 &&
      buffer[1] === 0x49 &&
      buffer[2] === 0x46 &&
      buffer[3] === 0x46 &&
      buffer[8] === 0x57 &&
      buffer[9] === 0x45 &&
      buffer[10] === 0x42 &&
      buffer[11] === 0x50
    ) {
      return "image/webp";
    }

    return null;
  }
}
