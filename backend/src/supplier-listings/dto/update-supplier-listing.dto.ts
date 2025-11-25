import { PartialType } from '@nestjs/swagger';
import { CreateSupplierListingDto } from './create-supplier-listing.dto';

export class UpdateSupplierListingDto extends PartialType(CreateSupplierListingDto) {}

