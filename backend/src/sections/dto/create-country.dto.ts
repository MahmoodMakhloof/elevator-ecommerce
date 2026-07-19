import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsOptional, IsBoolean } from 'class-validator';
import { ToBoolean } from '../../common/decorators/to-boolean.decorator';

export class CreateCountryDto {
  @ApiProperty({ example: 'Egypt' })
  @IsString()
  name: string;

  @ApiProperty({ example: 'مصر', required: false })
  @IsOptional()
  @IsString()
  nameAr?: string;

  @ApiProperty({ example: 'EG' })
  @IsString()
  code: string;

  @ApiProperty({ example: true, required: false, default: true })
  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  isActive?: boolean;
}
