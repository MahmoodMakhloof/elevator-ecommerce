import { IsIn, IsNotEmpty, IsOptional, IsString, IsUUID, ValidateNested } from "class-validator";
import { Type } from "class-transformer";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { TICKET_REF_TYPES, TicketRefType } from "../ticket-ref";

/** What the ticket is about: one of my orders, part requests, jobs, tenders or cabin orders. */
export class TicketRefDto {
  @ApiProperty({ enum: TICKET_REF_TYPES })
  @IsIn(TICKET_REF_TYPES as unknown as string[])
  type: TicketRefType;

  @ApiProperty()
  @IsUUID()
  id: string;
}

export class CreateTicketDto {
  @IsNotEmpty()
  @IsString()
  title: string;

  @IsNotEmpty()
  @IsString()
  message: string;

  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @IsString()
  attachments?: string; // JSON string of URLs

  @ApiPropertyOptional({ type: TicketRefDto, description: "Optional: the record the ticket is about (validated for ownership)" })
  @IsOptional()
  @ValidateNested()
  @Type(() => TicketRefDto)
  ref?: TicketRefDto;
}
