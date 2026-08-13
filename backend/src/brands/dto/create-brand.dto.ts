import { IsString, IsOptional, IsNumber, IsBoolean, MinLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { ToBoolean } from '../../common/decorators/to-boolean.decorator';

export class CreateBrandDto {
  @ApiProperty({ example: 'EGEC' })
  @IsString()
  @MinLength(1)
  name: string;

  @ApiProperty({ example: 'الغانم للمصاعد', required: false })
  @IsOptional()
  @IsString()
  nameAr?: string;

  @ApiProperty({ example: 'egec', required: false, description: 'Derived from the name when omitted' })
  @IsOptional()
  @IsString()
  slug?: string;

  @ApiProperty({ example: 'https://api.montralift.com/uploads/…/egec.webp', required: false })
  @IsOptional()
  @IsString()
  logo?: string;

  @ApiProperty({ example: 'Egyptian elevator components manufacturer', required: false })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ example: 'مصنع مكونات مصاعد مصري', required: false })
  @IsOptional()
  @IsString()
  descriptionAr?: string;

  @ApiProperty({ example: 0, required: false })
  @IsOptional()
  @IsNumber()
  order?: number;

  @ApiProperty({ example: true, required: false })
  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  isActive?: boolean;
}
