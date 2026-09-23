import { IsBoolean, IsEmail, IsNotEmpty, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { ToBoolean } from '../../common/decorators/to-boolean.decorator';

/**
 * Note what is absent: `role` and `isSuperAdmin`. The role is fixed to ADMIN by
 * the service, and the superadmin flag is granted only by
 * scripts/grant-superadmin.ts. With the global ValidationPipe's
 * forbidNonWhitelisted, sending either field is a 400 rather than a silently
 * ignored escalation attempt.
 */
export class CreateAdminDto {
  @ApiProperty({ example: 'Ahmed Mohamed' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name: string;

  @ApiProperty({ example: 'ahmed@montralift.com' })
  @IsEmail()
  email: string;

  @ApiProperty({ example: '+201234567890', required: false })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string;

  // Longer than the 8 the public register DTO asks for: this account can see
  // and change every order, price and payout on the platform.
  @ApiProperty({ minLength: 12 })
  @IsString()
  @MinLength(12)
  @MaxLength(200)
  password: string;
}

export class UpdateAdminStatusDto {
  @ApiProperty({ example: false })
  @ToBoolean()
  @IsBoolean()
  isActive: boolean;
}
