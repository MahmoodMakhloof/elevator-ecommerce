import { ApiProperty } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { IsNotEmpty, IsString, MaxLength } from "class-validator";

/** POST /sub-orders/:id/cannot-source — «تعذّر التوفير» from the assigned supplier. */
export class CannotSourceDto {
  @ApiProperty({ example: "نفد المخزون عند المورد الأصلي", description: "Why the supplier cannot source it (shown to admins)" })
  @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  reason!: string;
}
