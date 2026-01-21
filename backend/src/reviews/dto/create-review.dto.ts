import { IsNumber, IsString, IsOptional, Min, Max } from "class-validator";
import { ApiProperty } from "@nestjs/swagger";

export class CreateReviewDto {
  @ApiProperty({ example: "order-id", required: false })
  @IsOptional()
  @IsString()
  orderId?: string;

  @ApiProperty({ example: "item-id", required: false })
  @IsOptional()
  @IsString()
  itemId?: string;

  @ApiProperty({ example: "trader-id", required: false })
  @IsOptional()
  @IsString()
  traderId?: string;

  @ApiProperty({ example: 5, minimum: 1, maximum: 5 })
  @IsNumber()
  @Min(1)
  @Max(5)
  rating: number;

  @ApiProperty({ example: "Great item!", required: false })
  @IsOptional()
  @IsString()
  comment?: string;
}
