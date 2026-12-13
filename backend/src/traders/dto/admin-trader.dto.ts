import { PASSWORD_MIN_LENGTH } from '../../common/auth/password-policy';
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
} from "class-validator";
import { UpdateTraderDto } from "./update-trader.dto";

const upper = ({ value }: { value: unknown }) => (typeof value === "string" ? value.trim().toUpperCase() : value);
const upperList = ({ value }: { value: unknown }) =>
  Array.isArray(value) ? value.map((v) => (typeof v === "string" ? v.trim().toUpperCase() : v)) : value;
const optionalText = ({ value }: { value: unknown }) => {
  if (typeof value !== "string") return value;
  const v = value.trim();
  return v === "" ? undefined : v;
};

/** Open-market matching: where the trader works, what it sells, where it exports. */
export class TraderMarketFieldsDto {
  /** Where the trader works (ISO2); requests of this country reach it. */
  @ApiPropertyOptional({ example: "SA" })
  @IsOptional()
  @Transform(upper)
  @Matches(/^[A-Z]{2}$/)
  countryCode?: string;

  /** Categories the trader receives requests for (TraderCategory). Replaces the list. */
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @IsUUID("all", { each: true })
  interestCategoryIds?: string[];

  /** Countries the trader exports to, besides its own (TraderServedCountry). Replaces the list. */
  @ApiPropertyOptional({ type: [String], example: ["AE", "KW"] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @Transform(upperList)
  @Matches(/^[A-Z]{2}$/, { each: true })
  servedCountries?: string[];

  /** Founding partner («شريك مؤسس»): priority dispatch, free period, badge. Capped per country by market.foundingMaxPerCountry. */
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isFoundingTrader?: boolean;
}

/** PATCH /traders/admin/:id — the profile fields plus open-market matching. */
export class AdminUpdateTraderDto extends UpdateTraderDto {
  @ApiPropertyOptional({ example: "SA" })
  @IsOptional()
  @Transform(upper)
  @Matches(/^[A-Z]{2}$/)
  countryCode?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @IsUUID("all", { each: true })
  interestCategoryIds?: string[];

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @Transform(upperList)
  @Matches(/^[A-Z]{2}$/, { each: true })
  servedCountries?: string[];

  /** Founding partner on/off (cap per country, free period and welcome notice when turned on). */
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isFoundingTrader?: boolean;
}

/**
 * POST /traders/admin — creates a trader account that signs in to the business
 * app with its phone (WhatsApp code). Email and password are optional (needed
 * only for the web portal's email sign-in).
 */
export class AdminCreateTraderDto extends TraderMarketFieldsDto {
  @ApiProperty({ example: "Ahmed Mohamed" })
  @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name!: string;

  /** Required, except for a light trader (then it defaults to `name`). */
  @ApiPropertyOptional({ example: "Elevator Parts Co." })
  @Transform(optionalText)
  @IsOptional()
  @IsString()
  @MaxLength(150)
  companyName?: string;

  /**
   * «تاجر خفيف»: WhatsApp-only trader. Needs just name, phone, governorate and categories; it
   * receives requests on WhatsApp and answers from a signed link, without an app or a password.
   * The same phone can later sign in by OTP and take over this account (history and ratings kept).
   */
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  light?: boolean;

  /** Mobile, local to countryCode ("0512345678") or international ("+966512345678"). Becomes the sign-in phone. */
  @ApiProperty({ example: "+966512345678" })
  @IsString()
  @IsNotEmpty()
  @MaxLength(25)
  phone!: string;

  @ApiPropertyOptional() @Transform(optionalText) @IsOptional() @IsEmail() @MaxLength(191)
  email?: string;

  @ApiPropertyOptional({ minLength: PASSWORD_MIN_LENGTH }) @Transform(optionalText) @IsOptional() @IsString() @MinLength(PASSWORD_MIN_LENGTH) @MaxLength(100)
  password?: string;

  @ApiPropertyOptional() @Transform(optionalText) @IsOptional() @IsString() @MaxLength(2000)
  description?: string;

  @ApiPropertyOptional() @Transform(optionalText) @IsOptional() @IsString() @MaxLength(50)
  commercialRecord?: string;

  @ApiPropertyOptional() @Transform(optionalText) @IsOptional() @IsString() @MaxLength(50)
  taxId?: string;

  @ApiPropertyOptional() @Transform(optionalText) @IsOptional() @IsString() @MaxLength(300)
  address?: string;

  @ApiPropertyOptional() @Transform(optionalText) @IsOptional() @IsString() @MaxLength(80)
  city?: string;

  /** Region / governorate name (free text, as on the legacy profile). */
  @ApiPropertyOptional() @Transform(optionalText) @IsOptional() @IsString() @MaxLength(80)
  governorate?: string;

  /** Join application this account comes from (marked APPROVED and linked). */
  @ApiPropertyOptional() @IsOptional() @IsUUID()
  partnerApplicationId?: string;
}
