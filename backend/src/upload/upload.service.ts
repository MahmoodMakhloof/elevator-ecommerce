import { Injectable, InternalServerErrorException, BadRequestException } from "@nestjs/common";
import { writeFile, mkdir } from "fs/promises";
import { join } from "path";
import { randomBytes } from "crypto";

@Injectable()
export class UploadService {
  constructor() {}

  async uploadImage(file: Express.Multer.File) {
    try {
      // Validate file exists
      if (!file || !file.buffer) {
        throw new BadRequestException('No file provided or file has no buffer');
      }

      const uploadsDir = join(process.cwd(), "uploads");
      // ensure uploads directory exists
      await mkdir(uploadsDir, { recursive: true });

      // generate a random filename preserving extension
      const ext = (file.originalname || "").split(".").pop() || "bin";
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
      console.error("Upload error:", err);
      throw new InternalServerErrorException(`Failed to save uploaded file: ${err.message}`);
    }
  }
}
