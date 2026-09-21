import { Body, Controller, Get, Param, Post, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { JwtAuthGuard } from "../common/guards/jwt-auth.guard";
import { RolesGuard } from "../common/guards/roles.guard";
import { Roles } from "../common/decorators/roles.decorator";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { OffersService } from "../projects/offers.service";
import { ProjectQuotesService } from "../projects/project-quotes.service";
import { PublishQuoteDto } from "../projects/dto/publish-quote.dto";

/**
 * Admin-only surface for the quote-publishing workflow (2026-09-20 supplier
 * anonymity plan). Admin reviews the internal supplier offers — cost,
 * identity and suggested margin all included — and publishes one
 * Montra-branded ProjectQuote. Customers never reach this controller; their
 * view is served from ProjectsController's `:id/quote` routes instead.
 */
@ApiTags("admin/projects")
@Controller("admin/projects")
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles("ADMIN")
@ApiBearerAuth()
export class AdminProjectQuotesController {
  constructor(
    private readonly offersService: OffersService,
    private readonly quotesService: ProjectQuotesService,
  ) {}

  @Get(":id/offers")
  @ApiOperation({ summary: "Internal offers with supplier identity, cost and margin (admin)" })
  getOffers(@Param("id") id: string, @CurrentUser() user: any) {
    return this.offersService.getOffers(id, user.id, "ADMIN");
  }

  @Post(":id/quote")
  @ApiOperation({ summary: "Publish the Montra quotation to the customer (admin)" })
  publish(@Param("id") id: string, @CurrentUser() user: any, @Body() dto: PublishQuoteDto) {
    return this.quotesService.publish(id, user.id, dto);
  }
}
