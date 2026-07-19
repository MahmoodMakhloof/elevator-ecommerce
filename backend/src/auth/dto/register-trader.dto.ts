import { IsEmail, IsString, MinLength, IsOptional, IsObject, IsNotEmpty } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class RegisterTraderDto {
  @ApiProperty({ example: 'Ahmed Mohamed' })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiProperty({ example: 'trader@example.com' })
  @IsEmail()
  email: string;

  @ApiProperty({ example: 'password123', minLength: 8 })
  @IsString()
  @MinLength(8)
  password: string;

  @ApiProperty({ example: '+201234567890' })
  @IsString()
  @IsNotEmpty()
  phone: string;

  @ApiProperty({ example: 'Elevator Parts Co.' })
  @IsString()
  @IsNotEmpty()
  companyName: string;

  @ApiProperty({ example: 'Best elevator parts in Egypt', required: false })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ example: 'CR123456', required: false })
  @IsOptional()
  @IsString()
  commercialRecord?: string;

  @ApiProperty({ example: '123456789', required: false })
  @IsOptional()
  @IsString()
  taxId?: string;

  @ApiProperty({ example: '123 Main St, Cairo', required: false })
  @IsOptional()
  @IsString()
  address?: string;

  @ApiProperty({ example: 'Cairo', required: false })
  @IsOptional()
  @IsString()
  city?: string;

  @ApiProperty({ example: 'Cairo', required: false })
  @IsOptional()
  @IsString()
  governorate?: string;
}

