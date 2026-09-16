import { ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { IsInt, IsOptional, Min } from 'class-validator';
import { CreateSupplierListingDto } from './create-supplier-listing.dto';

export class UpdateSupplierListingDto extends PartialType(CreateSupplierListingDto) {
  @ApiPropertyOptional({
    example: 50,
    description:
      'Optimistic concurrency guard: the stock value the client last saw. If it no longer matches, the update is rejected with 409.',
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  expectedStock?: number;
}
