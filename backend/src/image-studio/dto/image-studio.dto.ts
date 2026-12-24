import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { ToBoolean } from '../../common/decorators/to-boolean.decorator';

export const PICTURE_KINDS = ['ITEM', 'CATEGORY'] as const;
export type PictureKind = (typeof PICTURE_KINDS)[number];

/** STUDIO: photographed again by the picture model. CUTOUT: the same photo, only its background removed. */
export const PICTURE_MODES = ['STUDIO', 'CUTOUT'] as const;
export type PictureMode = (typeof PICTURE_MODES)[number];

export class PictureTargetDto {
  @ApiProperty({ enum: PICTURE_KINDS })
  @IsIn(PICTURE_KINDS as unknown as string[])
  kind: PictureKind;

  @ApiProperty({ description: 'The product or the category' })
  @IsString()
  @MaxLength(64)
  id: string;
}

export class StartPictureDto extends PictureTargetDto {
  @ApiProperty({ enum: PICTURE_MODES })
  @IsIn(PICTURE_MODES as unknown as string[])
  mode: PictureMode;

  @ApiPropertyOptional({ description: 'The photo to work from: one of its pictures, or a new upload (POST /upload/image)' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  referenceUrl?: string;

  @ApiPropertyOptional({ description: 'What the admin asks for besides, in any language' })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;
}

/** multipart: `file` (the finished picture) and `clean` (the same without the watermark) go with these. */
export class SavePictureDto extends PictureTargetDto {
  @ApiPropertyOptional({ description: 'Product: keep the picture it replaces, after the new one' })
  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  keepOld?: boolean;

  @ApiPropertyOptional({ description: 'Product: also set it on the products whose main picture is the same as this one’s' })
  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  applyToSame?: boolean;
}
