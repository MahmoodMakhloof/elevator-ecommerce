import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  IsArray,
  IsNumber,
  IsString,
  MaxLength,
  ValidateIf,
  ValidateNested,
} from "class-validator";

/** Per request; the portal sends a big grid in batches (the JSON body limit is 100kb). */
export const QUICK_EDIT_MAX_ROWS = 1000;

export class QuickEditRowDto {
  @ApiProperty({ example: "item-uuid-here" })
  @IsString()
  @MaxLength(64)
  itemId: string;

  @ApiPropertyOptional({
    nullable: true,
    description: "Empty (null) means the supplier does not sell it: the row is skipped",
  })
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsNumber()
  supplierPrice?: number | null;

  @ApiPropertyOptional({ nullable: true, description: "Empty (null) means 0" })
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsNumber()
  stock?: number | null;
}

export class QuickEditListingsDto {
  @ApiProperty({ type: [QuickEditRowDto] })
  @IsArray()
  @ArrayMaxSize(QUICK_EDIT_MAX_ROWS)
  @ValidateNested({ each: true })
  @Type(() => QuickEditRowDto)
  rows: QuickEditRowDto[];
}
