import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../common/decorators/public.decorator';
import { ServiceRequestsService } from './service-requests.service';

/** Inspection fees + payment details for the storefront booking pages. Anonymous. */
@ApiTags('public')
@Controller('public/services')
export class ServicesConfigController {
  constructor(private readonly service: ServiceRequestsService) {}

  @Public()
  @Get('config')
  @ApiOperation({ summary: 'Inspection fees per service type, deposit percent, emergency phone, bank details' })
  config() {
    return this.service.getPublicConfig();
  }
}
