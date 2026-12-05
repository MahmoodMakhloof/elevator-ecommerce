import { IsString, IsOptional, IsBoolean, IsNumber, IsObject, Min, Max } from "class-validator";
import { ApiProperty } from "@nestjs/swagger";
import { ToBoolean } from "../../common/decorators/to-boolean.decorator";

export class UpdateTraderDto {
  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  companyName?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  descriptionAr?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  commercialRecord?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  taxId?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  address?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  city?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  governorate?: string;

  /** Geo region (GET /geo/countries/:code/regions); replaces the governorate text. */
  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  regionId?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  logo?: string;

  @ApiProperty({ required: false, description: "Primary pickup/warehouse location section ID" })
  @IsOptional()
  @IsString()
  pickupSectionId?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  isActive?: boolean;

  @ApiProperty({ required: false, description: "Supplier data verified by admin" })
  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  isVerified?: boolean;

  @ApiProperty({ required: false, description: "Custom (VIP) commission rate in percent points; null clears it" })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  customCommissionRate?: number | null;

  @ApiProperty({
    required: false,
    description: "Credit limit (EGP). null = global default, 0 = unlimited for this trader",
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  creditLimit?: number | null;

  @ApiProperty({ required: false, description: "Manual reliability score override (0-100)" })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  reliabilityScore?: number;

  @ApiProperty({
    required: false,
    description: "Brand authorizations for sensitive parts: [{brand, docUrl?, verifiedAt?}]",
  })
  @IsOptional()
  brandAuthorizations?: any;

  @ApiProperty({
    required: false,
    nullable: true,
    description:
      'Weekly opening hours, optional: { days: [{ day: 0..6 (0 = Sunday), open: "HH:MM", close: "HH:MM" }], note? }. ' +
      "Up to 2 ranges per day; close <= open runs past midnight; null clears. Shown on contact reveal (docs/API_V2.md).",
  })
  @IsOptional()
  @IsObject()
  openingHours?: Record<string, unknown> | null;
}
