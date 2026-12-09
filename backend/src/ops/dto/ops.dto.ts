import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString, IsUUID, Length, Matches, MaxLength } from 'class-validator';
import { PILOT_SECTIONS } from '../pilot-rules';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class JoinWaitlistDto {
  @ApiProperty({ example: 'EG' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @Matches(/^[A-Z]{2}$/)
  countryCode!: string;

  @ApiPropertyOptional() @IsOptional() @IsUUID() regionId?: string;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(100) city?: string;
  @ApiProperty() @Transform(trim) @IsString() @Length(6, 25) phone!: string;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(120) name?: string;
  @ApiPropertyOptional({ enum: PILOT_SECTIONS }) @IsOptional() @IsIn(PILOT_SECTIONS as unknown as string[]) section?: string;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(500) note?: string;
}

export class PilotScopeDto {
  @ApiPropertyOptional({ type: [String] }) @IsOptional() hiddenSections?: string[];
  @ApiPropertyOptional({ description: '{ countryCode: regionId[] }' }) @IsOptional() regions?: Record<string, string[]>;
  @ApiPropertyOptional() @IsOptional() @IsString() expectedVersion?: string;
}

export class QueueOwnerDto {
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @IsUUID() adminId?: string | null;
}
