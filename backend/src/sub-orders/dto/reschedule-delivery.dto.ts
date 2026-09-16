import { ApiProperty } from "@nestjs/swagger";
import { IsDateString, IsOptional, IsString } from "class-validator";

export class RescheduleDeliveryDto {
  @ApiProperty({
    example: "2025-01-15T10:00:00Z",
    description: "New delivery date (optional)",
    required: false,
  })
  // Typed string: implicit conversion would turn a Date-typed field into a
  // Date object before @IsDateString runs, rejecting every dated reschedule.
  @IsDateString()
  @IsOptional()
  newDeliveryDate?: string;

  @ApiProperty({
    example: "Client requested reschedule for next week",
    description: "Notes about the reschedule (optional)",
    required: false,
  })
  @IsString()
  @IsOptional()
  notes?: string;
}
