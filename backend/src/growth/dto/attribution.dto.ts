import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';

/**
 * What the website / the app sends along with «post a request» and «sign up»:
 * the first touch it remembered (UTM, QR sticker, a friend's code, click ids)
 * and, for the website's Meta Pixel, the ids that let the server's Conversions
 * API event match the browser's. Everything is re-checked by sanitizeAttribution
 * (growth/attribution.ts): this class only bounds the shape.
 */
export class AttributionDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(200) utmSource?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(200) utmMedium?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(300) utmCampaign?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(300) utmContent?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(300) utmTerm?: string;
  /** Code printed on a QR sticker (https://<site>/q/<code>). */
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(32) qrCode?: string;
  /** A friend's referral code (growth item 4 issues them). */
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(40) refCode?: string;
  /** Path (no query string) of the page that first brought the visitor. */
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(600) landingPath?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(300) fbclid?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(300) gclid?: string;
  /** Random install id (app / website), sent with a friend's code: only hashed for the referral review queue, never stored raw. */
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(64) deviceId?: string;
  /** ISO time of the first touch; older than the attribution window = ignored. */
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(40) capturedAt?: string;

  // ── Meta Pixel ↔ Conversions API dedup (website only; never stored) ──
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) metaEventId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(300) fbp?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(300) fbc?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(600) pageUrl?: string;
}
