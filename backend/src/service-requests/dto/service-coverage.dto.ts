import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsNumber,
  IsOptional,
  IsUUID,
  Min,
  ValidateNested,
} from 'class-validator';
import { ServiceType } from '@prisma/client';
import { ToBoolean } from '../../common/decorators/to-boolean.decorator';

export class CoverageQueryDto {
  @ApiProperty({ enum: ServiceType }) @IsEnum(ServiceType) type: ServiceType;
}

export class UpsertCoverageEntryDto {
  @ApiProperty() @IsUUID() sectionId: string;
  @ApiProperty({ enum: ServiceType }) @IsEnum(ServiceType) type: ServiceType;
  @ApiProperty() @ToBoolean() @IsBoolean() isEnabled: boolean;
  /** Null (or omitted) means "use the default fee from settings for this type". */
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsNumber() @Min(0) inspectionFee?: number | null;
}

export class UpsertCoverageDto {
  @ApiProperty({ type: [UpsertCoverageEntryDto] })
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(200) @ValidateNested({ each: true }) @Type(() => UpsertCoverageEntryDto)
  entries: UpsertCoverageEntryDto[];
}

export class SetOrdersEnabledDto {
  @ApiProperty() @IsUUID() sectionId: string;
  @ApiProperty() @ToBoolean() @IsBoolean() ordersEnabled: boolean;
}
