import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString, Length, Matches, MaxLength } from 'class-validator';
import { parsePhone, toAsciiDigits } from '../../common/phone/international-phone';
import { SUPPORTED_LOCALES } from '../../i18n/i18n';

const E164 = /^\+[1-9]\d{7,14}$/;

export class RequestPhoneOtpDto {
  /**
   * The country picked next to the phone field (ISO2). Only used to read a
   * local number ("0512345678" with SA); a number with "+" or "00" carries
   * its own country.
   */
  @ApiPropertyOptional({ example: 'EG', default: 'EG' })
  @IsOptional()
  @Matches(/^[A-Za-z]{2}$/)
  countryCode?: string;

  /** Normalised to E.164 ("+201012345678"). */
  @ApiProperty({ example: '01012345678' })
  @Transform(({ value, obj }) => parsePhone(value, typeof obj?.countryCode === 'string' ? obj.countryCode : 'EG')?.e164 ?? value)
  @IsString()
  @Matches(E164, { message: 'phone must be a valid mobile number' })
  phone!: string;
}

export class VerifyPhoneOtpDto extends RequestPhoneOtpDto {
  @ApiProperty({ example: '123456' })
  @Transform(({ value }) => (typeof value === 'string' ? toAsciiDigits(value).trim() : value))
  @Length(6, 6)
  @Matches(/^\d{6}$/)
  code!: string;

  /** Used only when this phone has no account yet. */
  @ApiPropertyOptional({ example: 'أحمد محمد' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  name?: string;

  /** Language for a new account (later changed with PATCH /auth/me/locale). */
  @ApiPropertyOptional({ enum: SUPPORTED_LOCALES })
  @IsOptional()
  @IsIn(SUPPORTED_LOCALES)
  locale?: string;

  /**
   * `business`: the business app — an unknown number gets 404 instead of a new
   * customer account (traders and factories register on the trader portal).
   */
  @ApiPropertyOptional({ enum: ['customer', 'business'] })
  @IsOptional()
  @IsIn(['customer', 'business'])
  audience?: 'customer' | 'business';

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
  @Transform(({ value }) => (typeof value === 'string' ? toAsciiDigits(value).trim() : value))
  @Length(6, 6)
  @Matches(/^\d{6}$/)
  code!: string;
}

export class UpdateLocaleDto {
  @ApiProperty({ enum: SUPPORTED_LOCALES })
  @IsIn(SUPPORTED_LOCALES)
  locale!: string;
}
