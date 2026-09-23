import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../common/decorators/public.decorator';
import { ServiceRequestsService } from './service-requests.service';
import { ServiceCoverageService } from './service-coverage.service';
import { CoverageQueryDto } from './dto/service-coverage.dto';

/** Inspection fees + payment details for the storefront booking pages. Anonymous. */
@ApiTags('public')
@Controller('public/services')
export class ServicesConfigController {
  constructor(
    private readonly service: ServiceRequestsService,
    private readonly coverage: ServiceCoverageService,
  ) {}

  @Public()
  @Get('config')
  @ApiOperation({ summary: 'Default inspection fees per service type, min fees, deposit percent, emergency phone' })
  config() {
    return this.service.getPublicConfig();
  }

  @Public()
  @Get('coverage')
  @ApiOperation({ summary: 'Governorates served for a service type, with the resolved fee per governorate' })
  coverageFor(@Query() query: CoverageQueryDto) {
    return this.coverage.listPublic(query.type);
  }
}
