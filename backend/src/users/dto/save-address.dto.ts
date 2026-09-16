import {
  IsBoolean,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from "class-validator";
import { ToBoolean } from "../../common/decorators/to-boolean.decorator";
export class SaveAddressDto {
  @IsString() @MinLength(1) @MaxLength(80) label: string;
  @IsString() @MinLength(1) @MaxLength(500) street: string;
  @IsString() @MinLength(1) @MaxLength(100) city: string;
  @IsString() @MinLength(1) @MaxLength(100) governorate: string;
  @IsOptional() @IsString() @MaxLength(20) zipCode?: string;
  @IsOptional() @IsString() @MaxLength(30) phone?: string;
  @IsOptional() @IsBoolean() isDefault?: boolean;
}
