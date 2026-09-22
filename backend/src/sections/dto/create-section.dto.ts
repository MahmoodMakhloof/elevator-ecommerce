import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsNumber, IsOptional, IsBoolean, Min, Max } from 'class-validator';
import { ToBoolean } from '../../common/decorators/to-boolean.decorator';

export class CreateSectionDto {
  @ApiProperty({ example: 'Cairo' })
  @IsString()
  name: string;

  @ApiProperty({ example: 'القاهرة', required: false })
  @IsOptional()
  @IsString()
  nameAr?: string;

  @ApiProperty({ example: 'country-uuid' })
  @IsString()
  countryId: string;

  @ApiProperty({ example: 30.0444 })
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude: number;

  @ApiProperty({ example: 31.2357 })
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude: number;

  @ApiProperty({ example: true, required: false, default: true })
  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  isActive?: boolean;

  @ApiProperty({ example: true, required: false, default: true, description: 'Whether Montra ships parts orders to this governorate' })
  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  ordersEnabled?: boolean;
}
