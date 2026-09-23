import { ApiPropertyOptional, ApiProperty } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  Length,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { ToBoolean } from '../../common/decorators/to-boolean.decorator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class UpdateWhatsAppConfigDto {
  @ApiPropertyOptional()
  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  botEnabled?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  notificationsEnabled?: boolean;

  @ApiPropertyOptional({ minimum: 10, maximum: 1000 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(10)
  @Max(1000)
  dailyProactiveCap?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(20)
  maxPerMinute?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: 72 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(72)
  handoffHours?: number;
}

export class ListConversationsQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({ enum: ['BOT', 'HUMAN'] })
  @IsOptional()
  @Transform(({ value }) => (value === '' ? undefined : value))
  @IsIn(['BOT', 'HUMAN'])
  mode?: 'BOT' | 'HUMAN';

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ default: 30 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 30;
}

export class ThreadQueryDto {
  @ApiPropertyOptional({ description: 'ISO timestamp; returns messages older than this' })
  @IsOptional()
  @IsISO8601()
  before?: string;

  @ApiPropertyOptional({ default: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 50;
}

export class WhatsAppReplyDto {
  @ApiProperty({ minLength: 1, maxLength: 3000 })
  @Transform(trim)
  @IsString()
  @Length(1, 3000)
  text!: string;
}

export class SetConversationModeDto {
  @ApiProperty({ enum: ['BOT', 'HUMAN'] })
  @IsIn(['BOT', 'HUMAN'])
  mode!: 'BOT' | 'HUMAN';
}

export class TraderWhatsAppNotifyDto {
  @ApiProperty()
  @ToBoolean()
  @IsBoolean()
  notify!: boolean;
}
