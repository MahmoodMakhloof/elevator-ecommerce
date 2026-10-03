import { ApiProperty } from "@nestjs/swagger";
import { IsArray, IsObject, IsString } from "class-validator";

export class SetExclusionsDto {
  @ApiProperty({ type: [String], description: "Category ids excluded from coverage" })
  @IsArray()
  @IsString({ each: true })
  categoryIds: string[];

  @ApiProperty({ type: [String], description: "Item ids excluded from coverage" })
  @IsArray()
  @IsString({ each: true })
  itemIds: string[];
}

export class PreviewAlternativeDto {
  @ApiProperty({ type: "object", additionalProperties: true, description: "A BOM alternative to preview" })
  @IsObject()
  alternative: Record<string, unknown>;
}
