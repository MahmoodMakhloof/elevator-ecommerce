import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsString, IsNotEmpty, IsOptional, MaxLength } from "class-validator";

export class AssignSubOrderDto {
  @ApiProperty({ description: "Trader ID to assign the SubOrder to" })
  @IsString()
  @IsNotEmpty()
  traderId: string;

  /**
   * Why the admin overrides the automatic supplier selection (audit trail:
   * SubOrderAssignment.selectionNote + activity log). Optional for API
   * compatibility; the admin app always asks for it.
   */
  @ApiPropertyOptional({ example: "المورّد المقترح لا يرد على الهاتف" })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}
