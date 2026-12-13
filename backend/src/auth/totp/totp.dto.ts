import { IsOptional, IsString, Length, Matches, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class TotpCodeDto {
  @ApiProperty({ example: '123456', description: '6-digit authenticator code' })
  @IsString()
  @Matches(/^\s*\d{3}\s?\d{3}\s*$/, { message: 'code must be 6 digits' })
  code: string;
}

export class TotpDisableDto {
  @ApiProperty()
  @IsString()
  @MaxLength(200)
  password: string;

  @ApiPropertyOptional({ description: '6-digit authenticator code' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  code?: string;

  @ApiPropertyOptional({ description: 'A recovery code, instead of `code`' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  recoveryCode?: string;
}

export class TotpLoginDto {
  @ApiProperty({ description: 'challengeToken returned by POST /auth/login' })
  @IsString()
  @Length(20, 2000)
  challengeToken: string;

  @ApiPropertyOptional({ description: '6-digit authenticator code' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  code?: string;

  @ApiPropertyOptional({ description: 'A recovery code, instead of `code`' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  recoveryCode?: string;

  @ApiPropertyOptional({ enum: ['web', 'app'] })
  @IsOptional()
  @IsString()
  client?: 'web' | 'app';
}
