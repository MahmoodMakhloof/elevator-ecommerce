import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { ArrayMaxSize, IsArray, IsObject, IsOptional, IsString } from "class-validator";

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

  @ApiPropertyOptional({
    description:
      "Typed confirmations (a switch's plan id, e.g. `market.featuredEnabled`) for opening a profit switch before the " +
      "earliest open date or with unmet KPI gates. Each is audit-logged. See GET /admin/monetization/readiness.",
    example: ["market.featuredEnabled"],
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  confirmOpen?: string[];
}
