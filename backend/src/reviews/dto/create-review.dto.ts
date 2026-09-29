import { IsNumber, IsString, IsOptional, Min, Max, MaxLength, IsInt } from "class-validator";
import { ApiProperty } from "@nestjs/swagger";

export class CreateReviewDto {
  @ApiProperty({ example: "order-id", required: false })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  orderId?: string;

  @ApiProperty({ example: "item-id", required: false })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  itemId?: string;

  // No traderId. The customer rates "Montra", never a specific supplier —
  // a client-supplied traderId would itself be an identity leak (the
  // client would have to know trader ids to send one), and the global
  // ValidationPipe (forbidNonWhitelisted) rejects a body carrying it.
  // Internally, ReviewsService.create fans one rating out to every trader
  // that fulfilled the order.

  @ApiProperty({ example: 5, minimum: 1, maximum: 5 })
  @IsNumber()
  @IsInt()
  @Min(1)
  @Max(5)
  rating: number;

  @ApiProperty({ example: "Great item!", required: false })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  comment?: string;
}
