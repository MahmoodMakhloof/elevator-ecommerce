import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { ServiceRequestStatus, ServiceType } from '@prisma/client';
import { SubmitPaymentReceiptDto } from '../../orders/dto/submit-payment-receipt.dto';
import { ToBoolean } from '../../common/decorators/to-boolean.decorator';
import { RECEIPT_URL, RECEIPT_URL_MESSAGE } from '../../upload/files-receipt-url';

export const BUILDING_TYPES = ['RESIDENTIAL', 'COMMERCIAL', 'MEDICAL', 'HOTEL', 'OTHER'] as const;
export const VISIT_SLOTS = ['MORNING', 'AFTERNOON', 'EVENING'] as const;
const PHONE = /^\+?[\d\s()-]{7,20}$/;
const HTTP_URL = /^https?:\/\/[^\s]+$/;
const UPLOAD_URL = /^(?:https?:\/\/[^\s]+|\/uploads\/[^\s]+)$/;

export class CreateServiceRequestDto {
  @ApiProperty({ enum: ServiceType }) @IsEnum(ServiceType) type: ServiceType;

  @ApiProperty({ enum: BUILDING_TYPES }) @IsIn(BUILDING_TYPES as unknown as string[]) buildingType: string;
  @ApiProperty() @Type(() => Number) @IsInt() @Min(1) @Max(200) floors: number;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(2) @Max(200) stops?: number;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(100) @Max(10000) capacityKg?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(60) doorType?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) existingBrand?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(3000) problemDescription?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional() @IsArray() @ArrayMaxSize(8)
  @IsString({ each: true }) @MaxLength(500, { each: true }) @Matches(UPLOAD_URL, { each: true })
  photoUrls?: string[];

  /** Which governorate the visit is booked into. The server resolves the fee and the
   * human-readable governorate label from this — a client-sent `governorate` string is ignored. */
  @ApiProperty() @IsUUID() sectionId: string;

  /** @deprecated Ignored server-side; kept optional for backward-compatible clients. */
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) governorate?: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(80) city: string;
  @ApiProperty() @IsString() @MinLength(3) @MaxLength(300) street: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(200) landmark?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(HTTP_URL) @MaxLength(500) mapUrl?: string;

  @ApiProperty() @IsString() @MinLength(2) @MaxLength(120) contactName: string;
  @ApiProperty() @Matches(PHONE) contactPhone: string;
  @ApiPropertyOptional() @IsOptional() @Matches(PHONE) altPhone?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(PHONE) whatsapp?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() preferredDate?: string;
  @ApiPropertyOptional({ enum: VISIT_SLOTS }) @IsOptional() @IsIn(VISIT_SLOTS as unknown as string[]) preferredSlot?: string;
}

/**
 * Same receipt rule as an order payment receipt, narrowed to a file our own
 * /upload/receipt produced — anything else could not be authorised by
 * FilesController and would point staff at an arbitrary external image. The
 * parent's validators still run; this one only adds to them.
 */
export class ServiceReceiptDto extends SubmitPaymentReceiptDto {
  @Matches(RECEIPT_URL, { message: RECEIPT_URL_MESSAGE })
  declare receiptUrl: string;
}

/**
 * The quote revision the customer is looking at. The admin can revise a
 * quote while it is open; accepting checks this against the current revision
 * so the customer never agrees to figures they were not shown.
 */
export class AcceptQuoteDto {
  @ApiProperty({ example: 1 }) @Type(() => Number) @IsInt() @Min(1) revision: number;
}

export class DeclineQuoteDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) reason?: string;
}

export class ReasonDto {
  @ApiProperty() @IsString() @MinLength(3) @MaxLength(500) reason: string;
}

export class ScheduleVisitDto {
  @ApiProperty() @IsDateString() scheduledAt: string;
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(120) engineerName: string;
  @ApiPropertyOptional() @IsOptional() @Matches(PHONE) engineerPhone?: string;
}

export class RecordReportDto {
  @ApiProperty() @IsString() @MinLength(10) @MaxLength(8000) findings: string;
  @ApiPropertyOptional({ type: [String] })
  @IsOptional() @IsArray() @ArrayMaxSize(10)
  @IsString({ each: true }) @MaxLength(500, { each: true }) @Matches(UPLOAD_URL, { each: true })
  attachmentUrls?: string[];
}

export class QuoteLineDto {
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(300) description: string;
  @ApiProperty() @Type(() => Number) @IsNumber() @Min(0.01) @Max(100000) quantity: number;
  @ApiProperty() @Type(() => Number) @IsNumber() @Min(0) @Max(100000000) unitPrice: number;
}

export class UpsertQuoteDto {
  @ApiProperty({ type: [QuoteLineDto] })
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(50) @ValidateNested({ each: true }) @Type(() => QuoteLineDto)
  lines: QuoteLineDto[];
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(100) depositPercent?: number;
  @ApiProperty() @IsDateString() validUntil: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(4000) notes?: string;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(60) contractMonths?: number;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(8) visitsPerMonth?: number;
}

export class AdminListQueryDto {
  @ApiPropertyOptional({ enum: ServiceRequestStatus }) @IsOptional() @IsEnum(ServiceRequestStatus) status?: ServiceRequestStatus;
  @ApiPropertyOptional({ enum: ServiceType }) @IsOptional() @IsEnum(ServiceType) type?: ServiceType;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) q?: string;
  /** Same set the sidebar badge counts: a receipt (inspection or deposit) is
   * waiting for a human. Lets the "needs review" quick filter reach requests
   * an equality filter on `status` alone can't — an ACCEPTED request with a
   * deposit receipt waiting has no dedicated status of its own. */
  @ApiPropertyOptional() @IsOptional() @ToBoolean() @IsBoolean() needsAction?: boolean;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit?: number;
}
