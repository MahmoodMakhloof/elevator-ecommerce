import { ApiProperty } from '@nestjs/swagger';
import { IsString } from 'class-validator';

export class CalculateDistanceDto {
  @ApiProperty({ example: 'section-uuid-1' })
  @IsString()
  sourceSectionId: string;

  @ApiProperty({ example: 'section-uuid-2' })
  @IsString()
  destinationSectionId: string;
}
