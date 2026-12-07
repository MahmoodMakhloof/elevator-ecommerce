import { BadRequestException, Body, Controller, Get, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsInt, IsOptional, IsString, Matches, Max, Min, ValidateNested } from 'class-validator';
import { Public } from '../common/decorators/public.decorator';
import { CartSharesService } from './cart-shares.service';
import { CART_SHARE_MAX_LINES, CART_SHARE_MAX_QTY, cartShareUrl } from './cart-share.util';

class CartShareLineDto {
  @IsString()
  @Matches(/^[0-9A-Za-z-]{1,64}$/)
  itemId: string;

  @IsInt()
  @Min(1)
  @Max(CART_SHARE_MAX_QTY)
  quantity: number;

  /** v11 quote cart: the line's cart section (omitted = BUY). QUOTE lines may be quote-only (unpriced) items. */
  @IsOptional()
  @IsIn(['BUY', 'QUOTE'])
  mode?: 'BUY' | 'QUOTE';
}

class CreateCartShareDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(CART_SHARE_MAX_LINES)
  @ValidateNested({ each: true })
  @Type(() => CartShareLineDto)
  items: CartShareLineDto[];
}

@ApiTags('Client Cart Shares (Public)')
@Controller('client/cart-shares')
export class CartSharesController {
  constructor(private readonly shares: CartSharesService) {}

  /**
   * A signed-in customer shares their cart (customer app «مشاركة السلة», e.g. a
   * technician sending the list to the building owner who pays). Same rows
   * and 7-day expiry as the WhatsApp bot's links; prices are never stored.
   */
  @Post()
  @ApiBearerAuth()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a ready cart link from cart lines (signed in)' })
  async create(@Body() dto: CreateCartShareDto) {
    const created = await this.shares.create(dto.items);
    if (!created) throw new BadRequestException('None of these items can be bought right now');
    const base = process.env.FRONTEND_CLIENT_URL?.trim() || 'https://montralift.com';
    return { ...created, url: cartShareUrl(base, created.token) };
  }

  @Public()
  @Get(':token')
  @ApiOperation({ summary: 'A ready cart link: its still-purchasable items at today’s prices (public)' })
  get(@Param('token') token: string) {
    return this.shares.get(token);
  }
}
