import { IsNotEmpty, IsString } from "class-validator";
import { ApiProperty } from "@nestjs/swagger";

export class MergeItemRequestDto {
  @ApiProperty({ description: "Existing item id to link this request to" })
  @IsString()
  @IsNotEmpty()
  itemId: string;
}
