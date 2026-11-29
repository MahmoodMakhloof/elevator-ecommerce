import { Injectable, InternalServerErrorException, BadRequestException, HttpException } from "@nestjs/common";
import { UploadedAssetKind } from "@prisma/client";
import { writeFile, mkdir, unlink } from "fs/promises";
import { join } from "path";
import { createHash, randomBytes } from "crypto";
import { RECEIPT_DIR, VERIFICATION_DIR, UploadedAssetService, backendHost, canonicalReceiptUrl } from "./uploaded-asset.service";
import { verificationDocPathFor } from "./files-receipt-url";

/** Who is uploading: the asset row records them and the quota is theirs. */
export interface Uploader {
  id: string;
  role?: string;
}

@Injectable()
export class UploadService {
  constructor(private readonly assets: UploadedAssetService) {}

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
  async uploadReceipt(file: Express.Multer.File, uploader: Uploader) {
    return this.saveValidatedImage(file, uploader, {
      kind: "RECEIPT",
      dir: RECEIPT_DIR(),
      // Built the same way attach rebuilds it, so the URL a customer gets back
      // is exactly the one they submit (API_PREFIX="/api/v1" used to yield
      // "host//api/v1/…", which the receipt DTOs then refused).
      url: canonicalReceiptUrl,
    });
  }

  /**
   * Verification documents (ID cards, commercial registers) of customers who
   * apply to be shown as a technician or company. Private like receipts;
   * served by FilesController to the uploader and admins only.
   */
  async uploadVerificationDoc(file: Express.Multer.File, uploader: Uploader) {
    return this.saveValidatedImage(file, uploader, {
      kind: "VERIFICATION_DOC",
      dir: VERIFICATION_DIR(),
      url: verificationDocPathFor,
    });
  }

  /**
   * A short voice note describing a part (how technicians already ask on
   * WhatsApp). Public like product images, under a random name, so traders can
   * play it; the format is checked from the bytes, not the declared type.
   */
  async uploadVoiceNote(file: Express.Multer.File, uploader: Uploader) {
    if (!file?.buffer) throw new BadRequestException("No file provided");
    if (file.buffer.length > UploadService.MAX_FILE_SIZE_BYTES) {
      throw new BadRequestException("Voice note too large (5 MB max, about 5 minutes)");
    }
    const detected = detectAudio(file.buffer);
    if (!detected) throw new BadRequestException("Unsupported audio. Allowed: WebM, Ogg, M4A/MP4, MP3.");
    await this.assets.assertWithinQuota(uploader, "AUDIO", file.buffer.length);
    const dir = join(process.cwd(), "uploads", "voice");
    await mkdir(dir, { recursive: true });
    const filename = `${Date.now()}-${randomBytes(6).toString("hex")}.${detected.ext}`;
    const filePath = join(dir, filename);
    await writeFile(filePath, file.buffer);
    try {
      await this.assets.record({
        kind: "AUDIO",
        filename,
        uploaderId: uploader.id,
        mimeType: detected.mime,
        sizeBytes: file.buffer.length,
        sha256: createHash("sha256").update(file.buffer).digest("hex"),
      });
    } catch (err) {
      await unlink(filePath).catch(() => undefined);
      throw err;
    }
    return `${backendHost()}/uploads/voice/${filename}`;
  }

  async uploadImage(file: Express.Multer.File, uploader: Uploader) {
    return this.saveValidatedImage(file, uploader, {
      kind: "IMAGE",
      dir: join(process.cwd(), "uploads"),
      url: (filename) => `${backendHost()}/uploads/${filename}`,
    });
  }

  private async saveValidatedImage(
    file: Express.Multer.File,
    uploader: Uploader,
    target: { kind: UploadedAssetKind; dir: string; url: (filename: string) => string },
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

      await this.assets.assertWithinQuota(uploader, target.kind, file.buffer.length);

      // ensure target directory exists
      await mkdir(target.dir, { recursive: true });

      // Random filename + extension derived from the validated MIME type.
      const filename = `${Date.now()}-${randomBytes(6).toString("hex")}.${ext}`;
      const filePath = join(target.dir, filename);

      // write file buffer to disk
      await writeFile(filePath, file.buffer);
      try {
        await this.assets.record({
          kind: target.kind,
          filename,
          uploaderId: uploader.id,
          mimeType: detectedMime,
          sizeBytes: file.buffer.length,
          sha256: createHash("sha256").update(file.buffer).digest("hex"),
        });
      } catch (err) {
        // A file with no row could never be attached or cleaned up.
        await unlink(filePath).catch(() => undefined);
        throw err;
      }

      return target.url(filename);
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

/** Audio container from magic bytes: what browsers and phones record. */
export function detectAudio(b: Buffer): { mime: string; ext: string } | null {
  if (b.length < 12) return null;
  // WebM/Matroska: 1A 45 DF A3 (Chrome, Android)
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return { mime: "audio/webm", ext: "webm" };
  // Ogg: "OggS" (Firefox, WhatsApp-style Opus)
  if (b.toString("latin1", 0, 4) === "OggS") return { mime: "audio/ogg", ext: "ogg" };
  // MP4/M4A: "ftyp" at offset 4 (Safari, iOS, Expo recordings)
  if (b.toString("latin1", 4, 8) === "ftyp") return { mime: "audio/mp4", ext: "m4a" };
  // MP3: ID3 tag or an MPEG frame sync
  if (b.toString("latin1", 0, 3) === "ID3" || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0)) return { mime: "audio/mpeg", ext: "mp3" };
  return null;
}
