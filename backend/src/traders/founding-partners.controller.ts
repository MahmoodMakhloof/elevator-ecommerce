import { BadRequestException, Controller, Delete, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { FoundingPartnersService } from './founding-partners.service';
import type { FoundingKind } from './founding-partners';

function kindOf(v: string): FoundingKind {
  const k = v.toUpperCase();
  if (k === 'SUPPLIER' || k === 'FACTORY') return k;
  throw new BadRequestException('kind must be supplier or factory');
}

/** «الشركاء المؤسسون»: the switches live in the settings registry (founding.*); this is the grant/revoke + overview side. */
@ApiTags('admin')
@Controller('admin/founding')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@ApiBearerAuth()
export class FoundingPartnersController {
  constructor(private readonly founding: FoundingPartnersService) {}

  @Get()
  @ApiOperation({ summary: 'Founding partners: settings, seats used/total per kind and country, and the partners' })
  overview() {
    return this.founding.overview();
  }

  @Post(':traderId/:kind')
  @ApiOperation({ summary: 'Grant founding-partner status (takes a seat; refused when the country is full)' })
  grant(@Param('traderId') traderId: string, @Param('kind') kind: string) {
    return this.founding.grant(traderId, kindOf(kind));
  }

  @Delete(':traderId/:kind')
  @ApiOperation({ summary: 'Revoke founding-partner status (frees the seat)' })
  revoke(@Param('traderId') traderId: string, @Param('kind') kind: string) {
    return this.founding.revoke(traderId, kindOf(kind));
  }
}
