import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString, Length, Matches, MaxLength } from 'class-validator';
import { EGYPTIAN_MOBILE, normaliseEgyptianMobile } from '../../partner-applications/phone.util';

export class RequestPhoneOtpDto {
  @ApiProperty({ example: '01012345678' })
  @Transform(({ value }) => normaliseEgyptianMobile(value))
  @Matches(EGYPTIAN_MOBILE, { message: 'phone must be an Egyptian mobile number (01xxxxxxxxx)' })
  phone!: string;
}

export class VerifyPhoneOtpDto extends RequestPhoneOtpDto {
  @ApiProperty({ example: '123456' })
  @Transform(({ value }) => (typeof value === 'string' ? value.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).trim() : value))
  @Length(6, 6)
  @Matches(/^\d{6}$/)
  code!: string;

  /** Used only when this phone has no account yet. */
  @ApiPropertyOptional({ example: 'أحمد محمد' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  name?: string;

  /**
   * `app`: the mobile app keeps the token itself (returned in the body).
   * `web` (default): the token goes in the session cookie only.
   */
  @ApiPropertyOptional({ enum: ['web', 'app'] })
  @IsOptional()
  @IsIn(['web', 'app'])
  client?: 'web' | 'app';
}

export class LinkPhoneDto extends RequestPhoneOtpDto {
  @ApiProperty({ example: '123456' })
  @Length(6, 6)
  @Matches(/^\d{6}$/)
  code!: string;
}
