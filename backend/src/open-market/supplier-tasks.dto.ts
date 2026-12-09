import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString, IsUUID, Matches, MaxLength } from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const upper = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toUpperCase() : value);

export class UnmetQueryDto {
  @ApiPropertyOptional({ example: 'EG' })
  @IsOptional()
  @Transform(upper)
  @Matches(/^[A-Z]{2}$/)
  countryCode?: string;
}

/** POST /admin/market/supplier-tasks — «مهمة: دوّر على مورّد» for one unmet-demand group. */
export class CreateSupplierTaskDto {
  @ApiProperty({ example: 'EG' })
  @Transform(upper)
  @Matches(/^[A-Z]{2}$/)
  countryCode!: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUUID()
  categoryId?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUUID()
  regionId?: string | null;

  @ApiPropertyOptional({ description: 'The group part key as the list returned it ("" for none).' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(80)
  partKey?: string;

  @ApiPropertyOptional({ description: 'First note on the task' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(1000)
  note?: string;
}

export class SupplierTaskListQueryDto {
  @ApiPropertyOptional({ enum: ['OPEN', 'IN_PROGRESS', 'TRADER_ADDED', 'NONE', 'ACTIVE'] })
  @IsOptional()
  @IsIn(['OPEN', 'IN_PROGRESS', 'TRADER_ADDED', 'NONE', 'ACTIVE'])
  status?: 'OPEN' | 'IN_PROGRESS' | 'TRADER_ADDED' | 'NONE' | 'ACTIVE';
}

export class UpdateSupplierTaskDto {
  @ApiPropertyOptional({ enum: ['OPEN', 'IN_PROGRESS', 'NONE'], description: 'TRADER_ADDED is set by linking a trader.' })
  @IsOptional()
  @IsIn(['OPEN', 'IN_PROGRESS', 'NONE'])
  status?: 'OPEN' | 'IN_PROGRESS' | 'NONE';

  @ApiPropertyOptional({ description: 'An admin user id, or null to unassign.', nullable: true })
  @IsOptional()
  @IsUUID()
  assigneeId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(1000)
  note?: string;
}

export class LinkSupplierTaskTraderDto {
  @ApiProperty()
  @IsUUID()
  traderId!: string;
}
