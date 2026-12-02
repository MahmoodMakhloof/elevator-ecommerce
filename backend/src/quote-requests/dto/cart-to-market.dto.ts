import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class CartToMarketLineDto {
  @ApiProperty() @IsString() @MaxLength(64) itemId!: string;
  @ApiProperty() @IsInt() @Min(1) @Max(10000) quantity!: number;
}

export class CartToMarketDto {
  @ApiProperty({ type: [CartToMarketLineDto], description: 'The cart lines that have no price' })
  @ValidateNested({ each: true })
  @Type(() => CartToMarketLineDto)
  @ArrayMinSize(1)
  @ArrayMaxSize(30)
  items!: CartToMarketLineDto[];

  @ApiProperty({ example: 'EG' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @Matches(/^[A-Z]{2}$/)
  countryCode!: string;

  @ApiPropertyOptional() @IsOptional() @IsUUID() regionId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) city?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(2) @MaxLength(200) title?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(4000) notes?: string;
  @ApiPropertyOptional({ enum: ['APP', 'WEB'] }) @IsOptional() @IsIn(['APP', 'WEB']) source?: 'APP' | 'WEB';
}
