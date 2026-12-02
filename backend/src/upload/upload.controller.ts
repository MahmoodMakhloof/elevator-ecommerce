import {
  Controller,
  Post,
  Get,
  UseInterceptors,
  UploadedFile,
  UseGuards,
  BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiConsumes } from '@nestjs/swagger';
import { UploadService } from './upload.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { UploadedAssetService } from './uploaded-asset.service';

const ALLOWED_UPLOAD_MIMES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

/**
 * 5 MB, matching UploadService's own cap. These disagreed: multer accepted up
 * to 10 MB and the service then rejected anything over 5, so a 5-10 MB file
 * was read fully into memory only to be thrown away.
 */
const MAX_UPLOAD_SIZE_BYTES = 5 * 1024 * 1024;

/**
 * Uploads write straight to disk with no per-user quota and no cleanup of
 * orphans, and the app-wide 100 req/min would have allowed ~500 MB a minute
 * from one address. This box has already been taken down once by a full disk
 * (64 GB of images), so the write rate is capped well below the global limit.
 * Env-overridable for bulk catalogue work.
 */
const UPLOAD_THROTTLE = {
  default: {
    limit: parseInt(process.env.UPLOAD_RATE_LIMIT || '20', 10),
    ttl: parseInt(process.env.UPLOAD_RATE_LIMIT_TTL_MS || '60000', 10),
  },
};

@ApiTags('upload')
@Controller('upload')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class UploadController {
  constructor(
    private readonly uploadService: UploadService,
    private readonly assets: UploadedAssetService,
  ) {}

  @Post('image')
  @Throttle(UPLOAD_THROTTLE)
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_UPLOAD_SIZE_BYTES, files: 1 },
      fileFilter: (_req, file, cb) => {
        if (ALLOWED_UPLOAD_MIMES.includes(file.mimetype)) {
          cb(null, true);
        } else {
          cb(new BadRequestException(`Only ${ALLOWED_UPLOAD_MIMES.join(', ')} images are allowed`), false);
        }
      },
    }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload an image' })
  async uploadImage(
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser() user: { id: string; role: string },
  ) {
    if (!file) {
      throw new BadRequestException('No file uploaded');
    }
    const url = await this.uploadService.uploadImage(file, user);
    return { url };
  }

  @Post('receipt')
  @Throttle(UPLOAD_THROTTLE)
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_UPLOAD_SIZE_BYTES, files: 1 },
      fileFilter: (_req, file, cb) => {
        if (ALLOWED_UPLOAD_MIMES.includes(file.mimetype)) {
          cb(null, true);
        } else {
          cb(new BadRequestException(`Only ${ALLOWED_UPLOAD_MIMES.join(', ')} images are allowed`), false);
        }
      },
    }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiOperation({
    summary:
      'Upload a payment receipt (stored privately; served via /files/receipts to the owner and finance/admin only)',
  })
  async uploadReceipt(
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser() user: { id: string; role: string },
  ) {
    if (!file) {
      throw new BadRequestException('No file uploaded');
    }
    const url = await this.uploadService.uploadReceipt(file, user);
    return { url };
  }

  @Post('voice-note')
  @Throttle(UPLOAD_THROTTLE)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_UPLOAD_SIZE_BYTES, files: 1 } }))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload a voice note for a part request (WebM, Ogg, M4A or MP3)' })
  async uploadVoiceNote(
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser() user: { id: string; role: string },
  ) {
    if (!file) {
      throw new BadRequestException('No file uploaded');
    }
    const url = await this.uploadService.uploadVoiceNote(file, user);
    return { url };
  }

  @Post('verification-doc')
  @Throttle(UPLOAD_THROTTLE)
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_UPLOAD_SIZE_BYTES, files: 1 },
      fileFilter: (_req, file, cb) => {
        if (ALLOWED_UPLOAD_MIMES.includes(file.mimetype)) {
          cb(null, true);
        } else {
          cb(new BadRequestException(`Only ${ALLOWED_UPLOAD_MIMES.join(', ')} images are allowed`), false);
        }
      },
    }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiOperation({
    summary:
      'Upload a verification document photo (ID, commercial register…). Private: only you and admins can open it.',
  })
  async uploadVerificationDoc(
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser() user: { id: string; role: string },
  ) {
    if (!file) {
      throw new BadRequestException('No file uploaded');
    }
    const url = await this.uploadService.uploadVerificationDoc(file, user);
    return { url };
  }

  @Get('storage-stats')
  @UseGuards(RolesGuard)
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Upload storage in use (admin)' })
  storageStats() {
    return this.assets.storageStats();
  }
}

