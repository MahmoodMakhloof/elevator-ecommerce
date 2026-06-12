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

  async uploadImage(file: Express.Multer.File) {
    try {
      // Validate file exists
      if (!file || !file.buffer) {
        throw new BadRequestException('No file provided or file has no buffer');
      }

      const ext = UploadService.ALLOWED_IMAGE_TYPES[file.mimetype];
      if (!ext) {
        throw new BadRequestException(
          "Unsupported file type. Allowed: JPEG, PNG, WebP, GIF."
        );
      }

      const uploadsDir = join(process.cwd(), "uploads");
      // ensure uploads directory exists
      await mkdir(uploadsDir, { recursive: true });

      // Random filename + extension derived from the validated MIME type.
      const filename = `${Date.now()}-${randomBytes(6).toString("hex")}.${ext}`;
      const filePath = join(uploadsDir, filename);

      // write file buffer to disk
      await writeFile(filePath, file.buffer);

      // return an absolute public URL that will be served from /uploads
      const backendHost =
        process.env.BACKEND_URL ||
        `http://localhost:${process.env.PORT || 4422}`;
      const publicUrl = `${backendHost}/uploads/${filename}`;
      return publicUrl;
    } catch (err) {
      // Preserve client errors (e.g. unsupported file type) instead of masking
      // them as a 500.
      if (err instanceof HttpException) {
        throw err;
      }
      console.error("Upload error:", err);
      throw new InternalServerErrorException(`Failed to save uploaded file: ${err.message}`);
    }
  }
}
