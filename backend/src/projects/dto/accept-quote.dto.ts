import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

/**
 * The quotation the customer is accepting. Publishing again supersedes the
 * previous quote with a new row, so accepting "whatever is published now"
 * could bind the customer to figures they never saw; the id pins it.
 */
export class AcceptProjectQuoteDto {
  @ApiProperty() @IsUUID() quoteId: string;

  /** Ignored; still accepted so old callers of :id/accept-offer don't 400 on it. */
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(64) offerId?: string;
}
