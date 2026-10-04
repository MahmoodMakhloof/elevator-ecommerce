import { ApiProperty } from "@nestjs/swagger";
import { Type } from "class-transformer";
import {
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from "class-validator";
import { DeliveryConfirmationType, DeliveryNoteStatus } from "@prisma/client";

/** POST /delivery-notes/sub-orders/:subOrderId/create */
export class CreateDeliveryNoteDto {
  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}

/**
 * POST /delivery-notes/:id/confirm. `confirmationType` is honoured for an
 * ADMIN only; a supplier's confirmation is always VENDOR_CLICK (the
 * controller ignores the field), so a trader can never claim CLIENT_ACK or
 * ADMIN_OVERRIDE.
 */
export class ConfirmDeliveryNoteDto {
  @ApiProperty({ required: false, enum: DeliveryConfirmationType })
  @IsOptional()
  @IsEnum(DeliveryConfirmationType)
  confirmationType?: DeliveryConfirmationType;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}

/** POST /delivery-notes/:id/reject (admin) */
export class RejectDeliveryNoteDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  reason: string;
}

/** POST /delivery-notes/:id/acknowledge (customer) */
export class AcknowledgeDeliveryNoteDto {
  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  feedback?: string;
}

/** PATCH /delivery-notes/:id/override (admin) */
export class AdminOverrideDeliveryNoteDto {
  @ApiProperty({ enum: [DeliveryNoteStatus.CONFIRMED, DeliveryNoteStatus.REJECTED] })
  @IsIn([DeliveryNoteStatus.CONFIRMED, DeliveryNoteStatus.REJECTED])
  status: DeliveryNoteStatus;

  @ApiProperty({ required: false, enum: DeliveryConfirmationType })
  @IsOptional()
  @IsEnum(DeliveryConfirmationType)
  confirmationType?: DeliveryConfirmationType;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  reason: string;
}

/** POST /delivery-notes/sub-orders/:subOrderId/admin-confirm (admin) */
export class AdminConfirmSubOrderDeliveryDto {
  @ApiProperty({ description: "How the admin verified the delivery (e.g. called the customer)" })
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  reason: string;
}

/** POST /delivery-notes/auto-confirm (admin) */
export class AutoConfirmDeliveryNotesDto {
  @ApiProperty({ required: false, example: 48 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(24 * 60)
  timeoutHours?: number;
}
