import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsInt,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';

class CartLineDto {
  @ApiProperty({ example: 'uuid-here', description: 'Item ID' })
  @IsString()
  itemId: string;

  @ApiProperty({ example: 2 })
  @IsInt()
  @Min(1)
  quantity: number;
}

export class CheckAvailabilityDto {
  @ApiProperty({
    example: [{ itemId: 'uuid', quantity: 2 }],
    description: 'Cart lines to check against live stock',
  })
  @IsArray()
  @ArrayNotEmpty()
  // A cart is a handful of lines; the cap keeps this cheap public endpoint from
  // being used to price-check the whole catalogue in one request.
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => CartLineDto)
  items: CartLineDto[];
}

export interface CartLineAvailability {
  itemId: string;
  name: string;
  nameAr?: string;
  requested: number;
  available: number;
  /** Current customer unit price — the one the order endpoint will charge.
   *  Null when the product is gone or has no active listing to price it. */
  price: number | null;
  /** Verified pro discount (pricing-engine/pro-discount.ts): set only when
   *  `price` is a pro price; then this is what everyone else pays. */
  regularPrice?: number;
  proDiscountType?: "TECHNICIAN" | "COMPANY";
  /** The product still exists and is listed for sale. */
  exists: boolean;
  /** Any stock at all — drives the "out of stock" badge. */
  isAvailable: boolean;
  /** Enough stock for the requested quantity — drives the checkout gate. */
  isEnough: boolean;
}
