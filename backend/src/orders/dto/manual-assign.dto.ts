import { IsUUID } from "class-validator";
import { ApiProperty } from "@nestjs/swagger";

/**
 * Body of POST /orders/:id/assignments/manual.
 *
 * This route used to take an inline `{ itemId: string; traderId: string }`
 * type. The global ValidationPipe works off class metadata, so an inline type
 * carries none and the body was never validated — `whitelist` and
 * `forbidNonWhitelisted` both silently did nothing on an admin route that
 * moves stock.
 */
export class ManualAssignDto {
  @ApiProperty({ example: "uuid-here", description: "Order item's item id" })
  @IsUUID()
  itemId: string;

  @ApiProperty({ example: "uuid-here", description: "TraderProfile id to assign" })
  @IsUUID()
  traderId: string;
}
