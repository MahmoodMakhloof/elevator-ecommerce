import { Controller, Post, Body, UseGuards, Get, Param } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { ReviewsService } from './reviews.service';
import { CreateReviewDto } from './dto/create-review.dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';

@ApiTags('reviews')
@Controller('reviews')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class ReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  @Post()
  @UseGuards(RolesGuard)
  @Roles('CUSTOMER')
  @ApiOperation({ summary: 'Create a review (customers only)' })
  create(@CurrentUser() user: any, @Body() dto: CreateReviewDto) {
    return this.reviewsService.create(user.id, dto);
  }

  @Get('reviewable-orders')
  @ApiOperation({ summary: 'Get orders that can be reviewed' })
  getReviewableOrders(@CurrentUser() user: any) {
    return this.reviewsService.getReviewableOrders(user.id);
  }

  @Get('order/:orderId')
  @ApiOperation({ summary: 'Get reviews for an order' })
  getOrderReviews(@CurrentUser() user: any, @Param('orderId') orderId: string) {
    return this.reviewsService.getOrderReviews(orderId, user.id, user.role);
  }
}

