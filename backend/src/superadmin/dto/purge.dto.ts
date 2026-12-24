import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsEnum, IsIn, IsInt, IsOptional, IsString, IsUUID, MaxLength, Min } from 'class-validator';
import { PurgeMode, PurgeTargetKind } from '@prisma/client';

/** What can be picked and purged by id. LEFTOVERS is not one of them: it has its own endpoint. */
export const PURGE_TARGETS: PurgeTargetKind[] = [PurgeTargetKind.TRADER, PurgeTargetKind.USER, PurgeTargetKind.ORDER];

export class CleanLeftoversDto {
  @ApiProperty({ description: 'The total the operator saw in the preview' })
  @IsInt()
  @Min(0)
  seen: number;
}

export class PurgePreviewDto {
  @ApiProperty({ enum: PURGE_TARGETS })
  @IsIn(PURGE_TARGETS)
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
