import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { TradersService } from './traders.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';

@ApiTags('traders')
@Controller('traders')
export class TradersController {
  constructor(private readonly tradersService: TradersService) {}

  @Get()
  @ApiOperation({ summary: 'Get all traders' })
  findAll() {
    return this.tradersService.findAll();
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get my trader profile' })
  getMyProfile(@CurrentUser() user: any) {
    return this.tradersService.getMyProfile(user.id);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get trader by ID' })
  findOne(@Param('id') id: string) {
    return this.tradersService.findOne(id);
  }

  @Get('slug/:slug')
  @ApiOperation({ summary: 'Get trader by slug' })
  findBySlug(@Param('slug') slug: string) {
    return this.tradersService.findBySlug(slug);
  }
}

