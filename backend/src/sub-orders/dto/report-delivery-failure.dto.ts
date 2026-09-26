import { ApiProperty } from "@nestjs/swagger";
import { IsEnum, IsNotEmpty, IsOptional, IsString, MaxLength } from "class-validator";

export enum DeliveryFailureReason {
  CLIENT_NOT_AVAILABLE = "CLIENT_NOT_AVAILABLE",
  CLIENT_REFUSED = "CLIENT_REFUSED",
  PAYMENT_NOT_READY = "PAYMENT_NOT_READY",
  SITE_NOT_READY = "SITE_NOT_READY",
  OTHER = "OTHER",
}

export class ReportDeliveryFailureDto {
  @ApiProperty({
    enum: DeliveryFailureReason,
    example: DeliveryFailureReason.CLIENT_NOT_AVAILABLE,
    description: "Reason for delivery failure (mandatory)",
  })
  @IsEnum(DeliveryFailureReason, {
    message: "Reason must be one of: CLIENT_NOT_AVAILABLE, CLIENT_REFUSED, PAYMENT_NOT_READY, SITE_NOT_READY, OTHER",
  })
  @IsNotEmpty()
  reason: DeliveryFailureReason;

  @ApiProperty({
    example: "Client was not available at the delivery address",
    description: "Additional notes about the delivery failure (optional, required if reason is OTHER)",
    required: false,
  })
  @IsString()
  @IsOptional()
  @MaxLength(1000)
  notes?: string;
}
