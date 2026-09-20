import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsEnum, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { PurgeMode, PurgeTargetKind } from '@prisma/client';

export class PurgePreviewDto {
  @ApiProperty({ enum: PurgeTargetKind })
  @IsEnum(PurgeTargetKind)
  kind: PurgeTargetKind;

  @ApiProperty()
  @IsUUID()
  id: string;

  @ApiProperty({ enum: PurgeMode })
  @IsEnum(PurgeMode)
  mode: PurgeMode;
}

export class PurgeExecuteDto extends PurgePreviewDto {
  @ApiPropertyOptional({
    description: 'Overrides BLOCK-severity blockers. Recorded on the audit row.',
  })
  @IsOptional()
  @IsBoolean()
  force?: boolean;

  @ApiProperty({
    description:
      "Must match the target's label exactly (company name / email / order number). " +
      'Checked server-side — a UI-only confirmation is not a control.',
  })
  @IsString()
  @MaxLength(255)
  confirmationText: string;
}
