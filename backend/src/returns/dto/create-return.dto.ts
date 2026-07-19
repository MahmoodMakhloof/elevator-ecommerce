import { ApiProperty } from "@nestjs/swagger";
import { IsString, IsArray, IsBoolean, IsOptional, ValidateNested, IsInt, Min, IsNotEmpty } from "class-validator";
import { Type } from "class-transformer";
import { ToBoolean } from "../../common/decorators/to-boolean.decorator";

export class ReturnItemDto {
  @ApiProperty({ description: "Order item ID to return" })
  @IsString()
  @IsNotEmpty()
  orderItemId: string;

  @ApiProperty({ description: "Quantity to return" })
  @IsInt()
  @Min(1)
  quantity: number;

  @ApiProperty({ description: "Reason for returning this item", required: false })
  @IsString()
  @IsOptional()
  reason?: string;

  @ApiProperty({ description: "Exchange item ID (if exchanging)", required: false })
  @IsString()
  @IsOptional()
  exchangeItemId?: string;

  @ApiProperty({ description: "Exchange quantity", required: false })
  @IsInt()
  @Min(1)
  @IsOptional()
  exchangeQuantity?: number;
}

export class CreateReturnDto {
  @ApiProperty({ description: "Order ID" })
  @IsString()
  @IsNotEmpty()
  orderId: string;

  @ApiProperty({ description: "Reason for return", type: String })
  @IsString()
  @IsNotEmpty()
  reason: string;

  @ApiProperty({ description: "Is this a shipping error?", default: false })
  @ToBoolean()
  @IsBoolean()
  @IsOptional()
  isShippingError?: boolean;

  @ApiProperty({ description: "Items to return", type: [ReturnItemDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ReturnItemDto)
  items: ReturnItemDto[];
}

