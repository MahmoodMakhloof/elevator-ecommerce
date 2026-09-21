import { ApiProperty } from "@nestjs/swagger";
import { IsObject } from "class-validator";

export class UpdateSiteSettingsDto {
  @ApiProperty({
    description:
      "Partial map of registry key → value. Unknown keys are rejected.",
    example: { "contact.whatsapp": "201016180477" },
  })
  @IsObject()
  values: Record<string, string>;
}
