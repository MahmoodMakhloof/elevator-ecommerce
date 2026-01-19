import { IsString, IsNotEmpty } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class AcceptOfferDto {
  @ApiProperty({
    description: 'ID of the supplier offer to accept',
    example: 'uuid-of-offer',
  })
  @IsString()
  @IsNotEmpty()
  offerId: string;
}
