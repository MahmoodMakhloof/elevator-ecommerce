import { ApiProperty } from "@nestjs/swagger";
import { IsDateString, IsOptional, IsString } from "class-validator";

export class RescheduleDeliveryDto {
  @ApiProperty({
    example: "2025-01-15T10:00:00Z",
    description: "New delivery date (optional)",
    required: false,
  })
  @IsDateString()
  @IsOptional()
  newDeliveryDate?: Date;

  @ApiProperty({
    example: "Client requested reschedule for next week",
    description: "Notes about the reschedule (optional)",
    required: false,
  })
  @IsString()
  @IsOptional()
  notes?: string;
}
