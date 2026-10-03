import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import {
  IsString,
  IsOptional,
  IsInt,
  Min,
  IsEnum,
  IsArray,
  IsNumber,
  IsDefined,
  ValidateNested,
  ArrayMaxSize,
  Max,
  MaxLength,
} from "class-validator";
import { Type } from "class-transformer";

/** Upper bounds: counts multiply BOM quantities, so an unbounded value is a DoS. */
export const MAX_SPEC_FEATURES = 50;
export const MAX_PROJECT_ELEVATORS = 500;
export const MAX_PROJECT_BUILDINGS = 200;
export const MAX_FLOORS = 200;

// Local enums to avoid Prisma Client issues in Docker
export enum DoorTypeEnum {
  SEMI_AUTOMATIC = "SEMI_AUTOMATIC",
  AUTOMATIC = "AUTOMATIC",
}

// Must stay in sync with prisma OriginPreference (schema.prisma) — these
// values are written to the database as-is and are what the client app sends.
export enum OriginPreferenceEnum {
  EGYPT = "EGYPT",
  TURKEY = "TURKEY",
  CHINA = "CHINA",
  EUROPE = "EUROPE",
  ITALY = "ITALY",
  OTHER = "OTHER",
}

export enum MachineTypeEnum {
  GEARED = "GEARED",
  GEARLESS = "GEARLESS",
}

export enum ControlTypeEnum {
  PLC = "PLC",
  MICROPROCESSOR = "MICROPROCESSOR",
}

export enum CabinTypeEnum {
  STAINLESS = "STAINLESS",
  WOOD = "WOOD",
  CUSTOM = "CUSTOM",
}

export class CreateProjectSpecificationDto {
  @ApiProperty({ example: 1000 })
  @IsInt()
  @Min(100)
  capacityKg: number;

  @ApiProperty({ example: 1.0 })
  @IsNumber()
  @Min(0.1)
  speedMps: number;

  @ApiProperty({ example: 6, description: "Number of stops (floors)" })
  @IsInt()
  @Min(2)
  @Max(MAX_FLOORS)
  stops: number;

  @ApiProperty({ enum: DoorTypeEnum })
  @IsEnum(DoorTypeEnum)
  doorType: string;

  @ApiPropertyOptional({ enum: OriginPreferenceEnum })
  @IsOptional()
  @IsEnum(OriginPreferenceEnum)
  doorOriginPreference?: string;

  @ApiProperty({ enum: MachineTypeEnum })
  @IsEnum(MachineTypeEnum)
  machineType: string;

  @ApiPropertyOptional({ enum: OriginPreferenceEnum })
  @IsOptional()
  @IsEnum(OriginPreferenceEnum)
  machineOriginPreference?: string;

  @ApiProperty({ enum: ControlTypeEnum })
  @IsEnum(ControlTypeEnum)
  controlType: string;

  @ApiPropertyOptional({
    type: [String],
    description: "Additional features such as ARD, VVVF, etc.",
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_SPEC_FEATURES)
  @IsString({ each: true })
  @MaxLength(100, { each: true })
  features?: string[];

  @ApiPropertyOptional({ enum: CabinTypeEnum })
  @IsOptional()
  @IsEnum(CabinTypeEnum)
  cabinType?: string;

  @ApiPropertyOptional({ description: 'Landing door clear width (cm), default 80', example: 80 })
  @IsOptional()
  @IsInt()
  @Min(50)
  @Max(300)
  doorWidthCm?: number;

  @ApiPropertyOptional({ description: 'Floor-to-floor height (m), default 3', example: 3 })
  @IsOptional()
  @IsNumber()
  @Min(2)
  @Max(10)
  floorHeightM?: number;

  @ApiPropertyOptional({ description: 'Pit depth (m), default 1.4', example: 1.4 })
  @IsOptional()
  @IsNumber()
  @Min(0.3)
  @Max(5)
  pitDepthM?: number;

  @ApiPropertyOptional({ description: 'Overhead / headroom (m), default 4', example: 4 })
  @IsOptional()
  @IsNumber()
  @Min(2)
  @Max(8)
  overheadM?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}

export class CreateProjectDto {
  @ApiProperty()
  @IsString()
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ example: 1 })
  @IsInt()
  @Min(1)
  @Max(MAX_PROJECT_BUILDINGS)
  buildingsCount: number;

  @ApiProperty({ example: 6 })
  @IsInt()
  @Min(2)
  @Max(MAX_FLOORS)
  floorsPerBuilding: number;

  @ApiProperty({ example: 2 })
  @IsInt()
  @Min(1)
  @Max(MAX_PROJECT_ELEVATORS)
  elevatorsCount: number;

  @ApiPropertyOptional({
    description:
      "Optional BOM pattern to use for this project. If not provided, highest priority active pattern will be used.",
  })
  @IsOptional()
  @IsString()
  patternId?: string;

  @ApiProperty({
    type: CreateProjectSpecificationDto,
    description: "Shared specification for all elevators in this project (v1)",
  })
  @IsDefined()
  @ValidateNested()
  @Type(() => CreateProjectSpecificationDto)
  spec: CreateProjectSpecificationDto;
}
