import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsObject, IsOptional } from "class-validator";

export class UpdateSiteSettingsDto {
  @ApiProperty({
    description:
      "Partial map of registry key → value. Unknown keys are rejected.",
    example: { "contact.whatsapp": "201016180477" },
  })
  @IsObject()
  values: Record<string, string>;

  @ApiPropertyOptional({
    description:
      "key → `versions[key]` from GET /admin/settings/all (null = key had no stored row). " +
      "A key that changed since is refused with 409 SETTINGS_STALE. Omitted = unchecked (logged).",
    example: { "contact.whatsapp": "2026-12-01T10:00:00.000Z" },
  })
  @IsOptional()
  @IsObject()
  expectedVersions?: Record<string, string | null>;
}
