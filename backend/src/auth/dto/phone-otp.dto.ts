import { DECLARED_ROLES, DeclaredRole } from '../declared-role';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsIn, IsOptional, IsString, Length, Matches, MaxLength, ValidateNested } from 'class-validator';
import { AttributionDto } from '../../growth/dto/attribution.dto';
import { parsePhone, toAsciiDigits } from '../../common/phone/international-phone';
import { SUPPORTED_LOCALES } from '../../i18n/i18n';

const E164 = /^\+[1-9]\d{7,14}$/;
const OTP_CHANNELS = ['whatsapp', 'sms'];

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

  /**
   * Normalised to E.164 ("+201012345678"). An unparseable number (or a known
   * Arab dial code with a landline) becomes '' and fails validation: never
   * fall back to the raw input, which could pass the generic E.164 regex.
   */
  @ApiProperty({ example: '01012345678' })
  @Transform(({ value, obj }) => parsePhone(value, typeof obj?.countryCode === 'string' ? obj.countryCode : 'EG')?.e164 ?? (typeof value === 'string' ? '' : value))
  @IsString()
  @Matches(E164, { message: 'phone must be a valid mobile number' })
  phone!: string;

  /**
   * `sms`: the user asked for the code by SMS ("لم يصلك الكود؟"). Default
   * WhatsApp, which itself falls back to SMS when WhatsApp fails and SMS is
   * configured. Ignored by verify/link.
   */
  @ApiPropertyOptional({ enum: OTP_CHANNELS, default: 'whatsapp' })
  @IsOptional()
  @IsIn(OTP_CHANNELS)
  channel?: 'whatsapp' | 'sms';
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

  /** New accounts only: what the person says they are (unverified). Later changed with PATCH /auth/me. */
  @ApiPropertyOptional({ enum: DECLARED_ROLES })
  @IsOptional()
  @IsIn(DECLARED_ROLES as unknown as string[])
  declaredRole?: DeclaredRole;

  /** First touch (UTM / QR / ref code). Stored only when this verification creates the account. */
  @ApiPropertyOptional({ type: () => AttributionDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => AttributionDto)
  attribution?: AttributionDto;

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

/** POST /auth/otp/proof — prove a phone without signing in (business app join form). */
export class LoginLinkDto {
  @IsString()
  @MaxLength(64)
  token!: string;
}

export class PhoneProofDto extends LinkPhoneDto {}

export class DeletionCodeDto {
  @ApiPropertyOptional({ enum: OTP_CHANNELS, default: 'whatsapp' })
  @IsOptional()
  @IsIn(OTP_CHANNELS)
  channel?: 'whatsapp' | 'sms';
}

/** DELETE /auth/me: the code sent to the sign-in phone, or the password of an email-only account. */
export class DeleteAccountDto {
  @ApiPropertyOptional({ example: '123456' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? toAsciiDigits(value).trim() : value))
  @Matches(/^\d{6}$/)
  code?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  password?: string;
}
