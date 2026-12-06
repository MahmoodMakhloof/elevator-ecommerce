import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import {
  ArrayMaxSize,
  IsArray,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
} from "class-validator";
import { Transform } from "class-transformer";
import { MAX_REPLY_ATTACHMENTS, REPLY_ATTACHMENT_URL } from "../reply-attachments";

export class CreateTicketMessageDto {
  /** Required unless the reply carries at least one photo. */
  @ApiProperty({ description: "Reply text (may be empty when photos are attached)", maxLength: 5000, required: false })
  @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
  // Text is required on a text-only reply; with photos it may be empty or absent.
  @ValidateIf(
    (o: CreateTicketMessageDto) =>
      !Array.isArray(o.attachments) || o.attachments.length === 0 || (o.body !== undefined && o.body !== null && o.body !== ""),
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(5000)
  body?: string;

  @ApiPropertyOptional({
    type: [String],
    maxItems: MAX_REPLY_ATTACHMENTS,
    description: "Up to 4 image URLs returned by POST /upload/image",
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_REPLY_ATTACHMENTS)
  @IsString({ each: true })
  @MaxLength(500, { each: true })
  @Matches(REPLY_ATTACHMENT_URL, { each: true, message: "Each attachment must be an image uploaded through /upload/image" })
  attachments?: string[];
}
