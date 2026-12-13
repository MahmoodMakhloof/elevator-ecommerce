import { PASSWORD_MIN_LENGTH } from '../../common/auth/password-policy';
import { IsEmail, IsString, MinLength, IsOptional, IsObject, IsNotEmpty, IsIn } from 'class-validator';
import { Transform } from 'class-transformer';
import { ARAB_COUNTRIES } from '../../geo/countries.data';
import { ApiProperty } from '@nestjs/swagger';

export class RegisterTraderDto {
  @ApiProperty({ example: 'Ahmed Mohamed' })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiProperty({ example: 'trader@example.com' })
  @IsEmail()
  email: string;

  @ApiProperty({ example: 'a-long-passphrase-1', minLength: PASSWORD_MIN_LENGTH })
  @IsString()
  @MinLength(PASSWORD_MIN_LENGTH)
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

  /** Where the business works (ISO2); part requests of this country reach it. Defaults to Egypt. */
  @ApiProperty({ example: 'EG', required: false })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @IsIn(ARAB_COUNTRIES.map((c) => c.code))
  countryCode?: string;
}

