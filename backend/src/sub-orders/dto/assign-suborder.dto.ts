import { ApiProperty } from "@nestjs/swagger";
import { IsString, IsNotEmpty } from "class-validator";

export class AssignSubOrderDto {
  @ApiProperty({ description: "Trader ID to assign the SubOrder to" })
  @IsString()
  @IsNotEmpty()
  traderId: string;
}

