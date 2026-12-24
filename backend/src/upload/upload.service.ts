import { Injectable, InternalServerErrorException, BadRequestException, HttpException } from "@nestjs/common";
import { UploadedAssetKind } from "@prisma/client";
import { createHash, randomBytes } from "crypto";
import { UploadedAssetService, canonicalReceiptUrl } from "./uploaded-asset.service";
import { StorageService, type Visibility } from "../storage/storage.service";
import { verificationDocPathFor } from "./files-receipt-url";
import { t } from "../i18n/i18n";

/** Who is uploading: the asset row records them and the quota is theirs. */
export interface Uploader {
  id: string;
  role?: string;
  /** Language of the error messages (from Accept-Language); Arabic by default. */
  locale?: string | null;
}

/**
 * Declared types we accept for an image upload. The bytes decide what is
 * stored (extension and Content-Type come from the detected format), so the
 * declared type only has to be plausible: some Android pickers say
 * "image/jpg", some clients send "application/octet-stream" or nothing.
 */
export function isPlausibleImageDeclaration(mime: string | undefined | null): boolean {
  const m = String(mime ?? "").trim().toLowerCase().split(";")[0];
  return m === "" || m === "application/octet-stream" || m.startsWith("image/");
}

/** HEIC/HEIF (iPhone camera default): ISO-BMFF with a heic/heix/mif1/msf1 brand. */
export function isHeic(b: Buffer): boolean {
  if (!b || b.length < 12 || b.toString("latin1", 4, 8) !== "ftyp") return false;
  return /^(heic|heix|hevc|hevx|heim|heis|mif1|msf1)$/.test(b.toString("latin1", 8, 12));
}

@Injectable()
export class UploadService {
  constructor(
    private readonly assets: UploadedAssetService,
    private readonly storage: StorageService,
  ) {}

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
      prefix: "receipts",
      visibility: "private",
      url: (filename) => canonicalReceiptUrl(filename),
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
      prefix: "verification",
      visibility: "private",
      url: verificationDocPathFor,
    });
  }

  /**
   * A short voice note describing a part (how technicians already ask on
   * WhatsApp). Public like product images, under a random name, so traders can
   * play it; the format is checked from the bytes, not the declared type.
   */
  async uploadVoiceNote(file: Express.Multer.File, uploader: Uploader) {
    const locale = uploader.locale;
    if (!file?.buffer?.length) throw new BadRequestException(t(locale, "upload.none"));
    if (file.buffer.length > UploadService.MAX_FILE_SIZE_BYTES) {
      throw new BadRequestException(t(locale, "upload.voiceTooLarge", { mb: UploadService.MAX_FILE_SIZE_BYTES / 1024 / 1024 }));
    }
    const detected = detectAudio(file.buffer);
    if (!detected) throw new BadRequestException(t(locale, "upload.voiceType"));
    await this.assets.assertWithinQuota(uploader, "AUDIO", file.buffer.length);
    const filename = `${Date.now()}-${randomBytes(6).toString("hex")}.${detected.ext}`;
    const key = `uploads/voice/${filename}`;
    const url = (await this.storage.put(key, file.buffer, detected.mime, "public"))!;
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
      await this.storage.delete(key, "public").catch(() => undefined);
      throw err;
    }
    return url;
  }

  async uploadImage(file: Express.Multer.File, uploader: Uploader) {
    return this.saveValidatedImage(file, uploader, {
      kind: "IMAGE",
      prefix: "uploads",
      visibility: "public",
    });
  }

  /**
   * A finished catalogue picture from the picture studio, and the same picture
   * without the watermark. The clean copy is private, under the same name: a new
   * watermark can then be stamped without drawing (and checking) everything again.
   */
  async uploadStudioPicture(file: Express.Multer.File, clean: Express.Multer.File | undefined, uploader: Uploader) {
    const url = await this.uploadImage(file, uploader);
    const mime = clean?.buffer?.length ? this.detectImageMimeFromBuffer(clean.buffer) : null;
    if (mime) {
      const name = url.slice(url.lastIndexOf("/") + 1).replace(/\.[a-z0-9]+$/, `.${UploadService.ALLOWED_IMAGE_TYPES[mime]}`);
      // The picture itself is saved: losing the spare copy must not undo it.
      await this.storage.put(`studio/${name}`, clean!.buffer, mime, "private").catch((e) => console.error("Clean picture copy failed:", e));
    }
    return url;
  }

  private async saveValidatedImage(
    file: Express.Multer.File,
    uploader: Uploader,
    target: {
      kind: UploadedAssetKind;
      prefix: "uploads" | "receipts" | "verification";
      visibility: Visibility;
      /** The URL handed back; public files default to their storage URL. */
      url?: (filename: string) => string;
    },
  ) {
    try {
      const locale = uploader.locale;
      if (!file || !file.buffer || !file.buffer.length) {
        throw new BadRequestException(t(locale, "upload.none"));
      }

      if (file.buffer.length > UploadService.MAX_FILE_SIZE_BYTES) {
        throw new BadRequestException(
          t(locale, "upload.imageTooLarge", { mb: UploadService.MAX_FILE_SIZE_BYTES / 1024 / 1024 }),
        );
      }

      // A declared non-image type (text/html, image/svg+xml…) is refused outright.
      if (!isPlausibleImageDeclaration(file.mimetype) || file.mimetype === "image/svg+xml") {
        throw new BadRequestException(t(locale, "upload.imageType"));
      }

      // The bytes are authoritative: the stored extension and Content-Type come
      // from the detected format, never from the declared type or the name.
      const detectedMime = this.detectImageMimeFromBuffer(file.buffer);
      if (!detectedMime) {
        throw new BadRequestException(t(locale, isHeic(file.buffer) ? "upload.heic" : "upload.imageType"));
      }
      const ext = UploadService.ALLOWED_IMAGE_TYPES[detectedMime];

      await this.assets.assertWithinQuota(uploader, target.kind, file.buffer.length);

      // Random filename + extension derived from the validated MIME type.
      const filename = `${Date.now()}-${randomBytes(6).toString("hex")}.${ext}`;
      const key = `${target.prefix}/${filename}`;
      const storedUrl = await this.storage.put(key, file.buffer, detectedMime, target.visibility);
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
        await this.storage.delete(key, target.visibility).catch(() => undefined);
        throw err;
      }

      return target.url ? target.url(filename) : storedUrl!;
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

/**
 * Audio container from magic bytes: what browsers and phones record.
 * expo-audio (the apps) writes AAC in MPEG-4 (.m4a) on both platforms; older
 * Android recorders write 3GP or raw ADTS AAC; browsers WebM/Ogg (Chrome,
 * Firefox) or MP4 (Safari).
 */
export function detectAudio(b: Buffer): { mime: string; ext: string } | null {
  if (!b || b.length < 12) return null;
  // WebM/Matroska: 1A 45 DF A3 (Chrome, Android)
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return { mime: "audio/webm", ext: "webm" };
  // Ogg: "OggS" (Firefox, WhatsApp-style Opus)
  if (b.toString("latin1", 0, 4) === "OggS") return { mime: "audio/ogg", ext: "ogg" };
  // ISO-BMFF: "ftyp" at offset 4. 3GP brands (3gp4, 3gp5, 3g2a…) → 3gpp; HEIC is an image, not audio.
  if (b.toString("latin1", 4, 8) === "ftyp") {
    if (isHeic(b)) return null;
    const brand = b.toString("latin1", 8, 12);
    if (/^3g[p2]/.test(brand)) return { mime: "audio/3gpp", ext: "3gp" };
    return { mime: "audio/mp4", ext: "m4a" }; // M4A, mp42, isom… (iOS, expo-audio, Safari)
  }
  // WAV: "RIFF"…"WAVE" (iOS linear PCM)
  if (b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WAVE") return { mime: "audio/wav", ext: "wav" };
  // Raw AAC (ADTS): sync 0xFFF, layer bits 00 — checked before MP3, whose frame sync overlaps.
  if (b[0] === 0xff && (b[1] & 0xf6) === 0xf0) return { mime: "audio/aac", ext: "aac" };
  // MP3: ID3 tag or an MPEG frame sync
  if (b.toString("latin1", 0, 3) === "ID3" || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0)) return { mime: "audio/mpeg", ext: "mp3" };
  return null;
}
