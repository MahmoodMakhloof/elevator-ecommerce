import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query, UploadedFiles, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { imageFileFilter } from '../upload/upload-filters';
import { PictureTargetDto, SavePictureDto, StartPictureDto } from './dto/image-studio.dto';
import { ImageStudioService } from './image-studio.service';

const MAX_FILE_BYTES = 5 * 1024 * 1024;

/** Professional pictures of products and categories, for the admin panel (docs/IMAGE_STUDIO.md). */
@ApiTags('Picture studio (admin)')
@Controller('admin/image-studio')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@ApiBearerAuth()
export class ImageStudioController {
  constructor(private readonly studio: ImageStudioService) {}

  @Get('status')
  @ApiOperation({ summary: 'Whether pictures can be made, how many are left today, and which products share this one’s picture' })
  status(@Query() target: PictureTargetDto) {
    return this.studio.status(target);
  }

  @Post('jobs')
  @HttpCode(HttpStatus.ACCEPTED)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOperation({ summary: 'Start making a picture; ask for it with the returned id' })
  start(@CurrentUser('id') adminId: string, @Body() dto: StartPictureDto) {
    return this.studio.start(adminId, dto);
  }

  @Get('jobs/:id')
  @ApiOperation({ summary: 'A picture in progress: its step, then the picture (base64, transparent background) or the reason it failed' })
  job(@CurrentUser('id') adminId: string, @Param('id') id: string) {
    return this.studio.job(adminId, id);
  }

  @Post('pictures')
  @UseInterceptors(
    FileFieldsInterceptor(
      [
        { name: 'file', maxCount: 1 },
        { name: 'clean', maxCount: 1 },
      ],
      { limits: { fileSize: MAX_FILE_BYTES, files: 2 }, fileFilter: imageFileFilter },
    ),
  )
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Save an accepted picture (with the watermark) as the main one, and its clean copy privately' })
  save(
    @CurrentUser('id') adminId: string,
    @Body() dto: SavePictureDto,
    @UploadedFiles() files?: { file?: Express.Multer.File[]; clean?: Express.Multer.File[] },
  ) {
    return this.studio.save(adminId, dto, files?.file?.[0], files?.clean?.[0]);
  }
}
