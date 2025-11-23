import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import {
  IsString,
  IsOptional,
  IsInt,
  Min,
  IsEnum,
  IsArray,
  IsNumber,
  ValidateNested,
} from "class-validator";
import { Type } from "class-transformer";
import {
  DoorType,
  OriginPreference,
  MachineType,
  ControlType,
  CabinType,
} from "@prisma/client";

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
  stops: number;

  @ApiProperty({ enum: DoorType })
  @IsEnum(DoorType)
  doorType: DoorType;

  @ApiPropertyOptional({ enum: OriginPreference })
  @IsOptional()
  @IsEnum(OriginPreference)
  doorOriginPreference?: OriginPreference;

  @ApiProperty({ enum: MachineType })
  @IsEnum(MachineType)
  machineType: MachineType;

  @ApiPropertyOptional({ enum: OriginPreference })
  @IsOptional()
  @IsEnum(OriginPreference)
  machineOriginPreference?: OriginPreference;

  @ApiProperty({ enum: ControlType })
  @IsEnum(ControlType)
  controlType: ControlType;

  @ApiPropertyOptional({
    type: [String],
    description: "Additional features such as ARD, VVVF, etc.",
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  features?: string[];

  @ApiPropertyOptional({ enum: CabinType })
  @IsOptional()
  @IsEnum(CabinType)
  cabinType?: CabinType;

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
  buildingsCount: number;

  @ApiProperty({ example: 6 })
  @IsInt()
  @Min(2)
  floorsPerBuilding: number;

  @ApiProperty({ example: 2 })
  @IsInt()
  @Min(1)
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
  @ValidateNested()
  @Type(() => CreateProjectSpecificationDto)
  spec: CreateProjectSpecificationDto;
}
