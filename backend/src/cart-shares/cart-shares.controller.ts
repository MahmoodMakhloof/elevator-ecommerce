import { Controller, Get, Param } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../common/decorators/public.decorator';
import { CartSharesService } from './cart-shares.service';

@ApiTags('Client Cart Shares (Public)')
@Controller('client/cart-shares')
export class CartSharesController {
  constructor(private readonly shares: CartSharesService) {}

  @Public()
  @Get(':token')
  @ApiOperation({ summary: 'A ready cart link: its still-purchasable items at today’s prices (public)' })
  get(@Param('token') token: string) {
    return this.shares.get(token);
  }
}
