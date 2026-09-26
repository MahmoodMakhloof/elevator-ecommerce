import {
  IsArray,
  ArrayMaxSize,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  ValidateNested,
  ArrayMinSize,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/** Which wall a door sits on (stored inside doorPlacements JSON) */
export enum CabinWall {
  FRONT = 'FRONT',
  BACK = 'BACK',
  LEFT = 'LEFT',
  RIGHT = 'RIGHT',
}

export class DoorPlacementDto {
  @ApiProperty({ enum: CabinWall })
  @IsEnum(CabinWall)
  wall: CabinWall;

  @ApiProperty({ description: 'Distance (mm) from the wall start corner to the door leading edge' })
  @IsNumber()
  @Min(0)
  offsetMm: number;

  @ApiProperty({ description: 'Door clear opening width (mm)' })
  @IsNumber()
  @Min(1)
  widthMm: number;

  @ApiPropertyOptional({ description: 'Per-door style override (defaults to the design door style)' })
  @IsOptional()
  @IsUUID()
  doorStyleId?: string;
}

/**
 * The geometry + selections that define a cabin. Used for quoting (selections
 * may be partial while still designing) and as the base for create/update.
 */
export class CabinDesignInputDto {
  @ApiProperty()
  @IsInt()
  @Min(1)
  widthMm: number;

  @ApiProperty()
  @IsInt()
  @Min(1)
  depthMm: number;

  @ApiProperty()
  @IsInt()
  @Min(1)
  heightMm: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  wallMaterialId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  ceilingMaterialId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  floorOptionId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  doorStyleId?: string;

  @ApiProperty({ type: [DoorPlacementDto] })
  @IsArray()
  @ArrayMaxSize(8)
  @ValidateNested({ each: true })
  @Type(() => DoorPlacementDto)
  doorPlacements: DoorPlacementDto[];
}

/** Quote a design against a manufacturer (manufacturerId comes from the route). */
export class QuoteCabinDto extends CabinDesignInputDto {}

/** Create/save a (DRAFT) design — manufacturer chosen first. */
export class CreateCabinDesignDto extends CabinDesignInputDto {
  @ApiProperty()
  @IsUUID()
  manufacturerId: string;
}

/** Update a DRAFT design (all fields optional; door list required if present). */
export class UpdateCabinDesignDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  widthMm?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  depthMm?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  heightMm?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  wallMaterialId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  ceilingMaterialId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  floorOptionId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  doorStyleId?: string;

  @ApiPropertyOptional({ type: [DoorPlacementDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(8)
  @ValidateNested({ each: true })
  @Type(() => DoorPlacementDto)
  doorPlacements?: DoorPlacementDto[];
}

/** Submit a design into a real cabin order. */
export class SubmitCabinOrderDto {
  @ApiPropertyOptional()
  @IsOptional()
  shippingAddress?: any;

  @ApiPropertyOptional()
  @IsOptional()
  billingAddress?: any;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}
