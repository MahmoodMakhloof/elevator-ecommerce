import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { UserThrottle, UserThrottleGuard } from '../common/throttle/user-throttle.guard';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { OpenMarketService } from './open-market.service';
import { PushService, isExpoPushToken } from './push.service';
import {
  AdminPartRequestQueryDto,
  CreatePartRequestDto,
  ListQueryDto,
  RateOfferDto,
  RegisterDeviceDto,
  SetServedCountriesDto,
  SetTraderCategoriesDto,
  SubmitOfferDto,
  TraderInboxQueryDto,
  UpdatePartRequestDto,
} from './dto/open-market.dto';

/**
 * Rate limits per signed-in user, not per IP (carrier NAT puts many phones on
 * one address): the global IP throttler is skipped on these controllers and
 * UserThrottleGuard counts per user id. Daily caps on requests/offers are
 * enforced in the service (market-policy.ts).
 */
const MARKET_READ_THROTTLE = { limit: 120, ttl: 60_000, name: 'market-read' };
const MARKET_WRITE_THROTTLE = { limit: 30, ttl: 60_000, name: 'market-write' };
/** Posting requests: generous for a technician on a busy day, tight enough to stop bursts. */
const CREATE_THROTTLE = { limit: 20, ttl: 3_600_000, name: 'market-create' };

/** Customers (technicians, installers, anyone): post requests, compare offers, contact, rate. */
@ApiTags('open-market')
@Controller('market')
@SkipThrottle()
@UseGuards(JwtAuthGuard, RolesGuard, UserThrottleGuard)
@UserThrottle(MARKET_READ_THROTTLE)
@Roles('CUSTOMER', 'TRADER', 'CABIN_MANUFACTURER')
@ApiBearerAuth()
export class OpenMarketCustomerController {
  constructor(private readonly market: OpenMarketService) {}

  @Post('requests')
  @UserThrottle(CREATE_THROTTLE)
  @ApiOperation({ summary: 'Post a part request; interested traders are notified' })
  create(@CurrentUser('id') userId: string, @Body() dto: CreatePartRequestDto) {
    return this.market.createRequest(userId, dto);
  }

  @Get('requests')
  @ApiOperation({ summary: 'My part requests, newest first, with the best price so far' })
  list(@CurrentUser('id') userId: string, @Query() q: ListQueryDto) {
    return this.market.listMyRequests(userId, q);
  }

  @Get('requests/:id')
  @ApiOperation({ summary: 'One of my requests with its offers, cheapest first' })
  get(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.market.getMyRequest(userId, id);
  }

  @Patch('requests/:id')
  @UserThrottle(MARKET_WRITE_THROTTLE)
  @ApiOperation({ summary: 'Edit the details of my open request (only before the first offer)' })
  update(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdatePartRequestDto) {
    return this.market.updateRequest(userId, id, dto);
  }

  @Post('requests/:id/extend')
  @HttpCode(HttpStatus.OK)
  @UserThrottle(MARKET_WRITE_THROTTLE)
  @ApiOperation({ summary: 'Extend my request once (open, or expired in the last 7 days)' })
  extend(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.market.extendRequest(userId, id);
  }

  @Post('requests/:id/repost')
  @UserThrottle(CREATE_THROTTLE)
  @ApiOperation({ summary: 'Post an expired/closed request again as a new one' })
  repost(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.market.repostRequest(userId, id);
  }

  @Post('requests/:id/close')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'I found what I need: stop accepting offers' })
  close(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.market.closeRequest(userId, id, 'CLOSED');
  }

  @Post('requests/:id/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cancel my request' })
  cancel(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.market.closeRequest(userId, id, 'CANCELLED');
  }

  @Post('offers/:offerId/contact')
  @HttpCode(HttpStatus.OK)
  @UserThrottle(MARKET_WRITE_THROTTLE)
  @ApiOperation({ summary: "The trader's phone and WhatsApp for an offer on my request" })
  contact(@CurrentUser('id') userId: string, @Param('offerId', ParseUUIDPipe) offerId: string) {
    return this.market.revealContact(userId, offerId);
  }

  @Post('offers/:offerId/review')
  @UserThrottle(MARKET_WRITE_THROTTLE)
  @ApiOperation({ summary: 'Rate the trader of an offer I contacted' })
  rate(
    @CurrentUser('id') userId: string,
    @Param('offerId', ParseUUIDPipe) offerId: string,
    @Body() dto: RateOfferDto,
  ) {
    return this.market.rateOffer(userId, offerId, dto);
  }
}

/** Traders: choose categories, see requests sent to them, answer with offers. */
@ApiTags('open-market')
@Controller('trader/market')
@SkipThrottle()
@UseGuards(JwtAuthGuard, RolesGuard, UserThrottleGuard)
@UserThrottle(MARKET_READ_THROTTLE)
@Roles('TRADER', 'CABIN_MANUFACTURER')
@ApiBearerAuth()
export class OpenMarketTraderController {
  constructor(private readonly market: OpenMarketService) {}

  @Get('categories')
  @ApiOperation({ summary: 'Categories I receive requests for' })
  async categories(@CurrentUser('id') userId: string) {
    return this.market.getTraderCategories(await this.market.traderIdFor(userId));
  }

  @Put('categories')
  @ApiOperation({ summary: 'Replace the categories I receive requests for' })
  async setCategories(@CurrentUser('id') userId: string, @Body() dto: SetTraderCategoriesDto) {
    return this.market.setTraderCategories(await this.market.traderIdFor(userId), dto.categoryIds);
  }

  @Get('countries')
  @ApiOperation({ summary: 'My country and the countries I export to' })
  async countries(@CurrentUser('id') userId: string) {
    return this.market.getServedCountries(await this.market.traderIdFor(userId));
  }

  @Put('countries')
  @ApiOperation({ summary: 'Countries I export to (requests from them reach me too)' })
  async setCountries(@CurrentUser('id') userId: string, @Body() dto: SetServedCountriesDto) {
    return this.market.setServedCountries(await this.market.traderIdFor(userId), dto.countryCodes);
  }

  @Get('stats')
  @ApiOperation({ summary: 'My market numbers: requests received, offers sent, contacted, response rate, rating' })
  async stats(@CurrentUser('id') userId: string) {
    return this.market.traderStats(await this.market.traderIdFor(userId));
  }

  @Get('requests')
  @ApiOperation({ summary: 'Requests sent to me (tab: new | offered | closed | history)' })
  async inbox(@CurrentUser('id') userId: string, @Query() q: TraderInboxQueryDto) {
    return this.market.traderInbox(await this.market.traderIdFor(userId), q);
  }

  @Get('requests/:id')
  @ApiOperation({ summary: 'One request (marks it seen)' })
  async get(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.market.traderGetRequest(await this.market.traderIdFor(userId), id);
  }

  @Put('requests/:id/offer')
  @UserThrottle(MARKET_WRITE_THROTTLE)
  @ApiOperation({ summary: 'Send or update my offer (one or more prices)' })
  async offer(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SubmitOfferDto) {
    return this.market.submitOffer(await this.market.traderIdFor(userId), id, dto);
  }

  @Delete('requests/:id/offer')
  @ApiOperation({ summary: 'Withdraw my offer' })
  async withdraw(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.market.withdrawOffer(await this.market.traderIdFor(userId), id);
  }

  @Post('requests/:id/decline')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Not available: hide it and stop reminders' })
  async decline(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.market.declineRequest(await this.market.traderIdFor(userId), id);
  }
}

/** Admin: watch the market, especially requests nobody answered. */
@ApiTags('admin')
@Controller('admin/part-requests')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@ApiBearerAuth()
export class OpenMarketAdminController {
  constructor(private readonly market: OpenMarketService) {}

  @Get()
  @ApiOperation({ summary: 'Part requests (filter: status, noOffers, search)' })
  list(@Query() q: AdminPartRequestQueryDto) {
    return this.market.adminList(q);
  }

  @Get(':id')
  @ApiOperation({ summary: 'A part request with its offers, reveals and dispatches' })
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.market.adminGet(id);
  }
}

/** Push devices of the signed-in user (the mobile app registers on sign-in). */
@ApiTags('devices')
@Controller('devices')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class DevicesController {
  constructor(private readonly push: PushService) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Register this device for push notifications' })
  register(@CurrentUser('id') userId: string, @Body() dto: RegisterDeviceDto) {
    if (!isExpoPushToken(dto.token)) throw new BadRequestException('Not an Expo push token');
    return this.push.register(userId, dto.token, dto.platform);
  }

  @Delete(':token')
  @ApiOperation({ summary: 'Stop push notifications on this device (sign-out)' })
  unregister(@CurrentUser('id') userId: string, @Param('token') token: string) {
    return this.push.unregister(userId, token);
  }
}
