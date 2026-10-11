import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Patch,
  Delete,
  Put,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { ProjectsService } from './projects.service';
import { CreateProjectDto } from './dto/create-project.dto';
import { UpdateProjectDto } from './dto/update-project.dto';
import { CreateBomItemDto, UpdateBomItemDto } from './dto/bom-item.dto';
import { RejectQuoteDto } from './dto/reject-quote.dto';
import { AcceptProjectQuoteDto } from './dto/accept-quote.dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { OffersService } from './offers.service';
import { BomPatternsService } from './bom-patterns.service';
import { ProjectQuotesService } from './project-quotes.service';

@ApiTags('projects')
@Controller('projects')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class ProjectsController {
  constructor(
    private readonly projectsService: ProjectsService,
    private readonly offersService: OffersService,
    private readonly bomPatternsService: BomPatternsService,
    private readonly projectQuotesService: ProjectQuotesService,
  ) {}

  @Post()
  @ApiOperation({ summary: 'Create a new project and generate initial BOM' })
  create(@CurrentUser() user: any, @Body() dto: CreateProjectDto) {
    return this.projectsService.create(user.id, dto);
  }

  @Get()
  @ApiOperation({ summary: 'List projects for current installer' })
  findAll(@CurrentUser() user: any) {
    return this.projectsService.findAll(user.id);
  }

  @Get('patterns/active')
  @ApiOperation({ summary: 'List active BOM patterns (for installers)' })
  getActivePatterns(@CurrentUser() user: any) {
    // We just ensure user is authenticated via JwtAuthGuard; any role can read
    return this.bomPatternsService.findActive();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get project with specs, BOM, and offers' })
  findOne(@Param('id') id: string, @CurrentUser() user: any) {
    return this.projectsService.findOne(id, user.id);
  }

  @Get(':id/orders')
  @ApiOperation({ summary: 'Get project orders (one per supplier) for customer' })
  async getProjectOrders(@Param('id') id: string, @CurrentUser() user: any) {
    return this.projectsService.getProjectOrders(id, user.id);
  }

  @Get(':id/quote')
  @ApiOperation({ summary: 'The Montra quotation for this project, or null' })
  async getQuote(@Param('id') id: string, @CurrentUser() user: any) {
    return (await this.projectQuotesService.getActiveQuote(id, user.id)) ?? {};
  }

  @Post(':id/quote/accept')
  @ApiOperation({ summary: 'Accept the Montra quotation' })
  acceptQuote(@Param('id') id: string, @CurrentUser() user: any, @Body() dto: AcceptProjectQuoteDto) {
    return this.projectsService.acceptOffer(id, user.id, dto.quoteId);
  }

  @Post(':id/quote/reject')
  @ApiOperation({ summary: 'Reject the Montra quotation' })
  rejectQuote(@Param('id') id: string, @CurrentUser() user: any, @Body() dto: RejectQuoteDto) {
    return this.projectQuotesService.reject(id, user.id, dto.reason);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update project and its main specification' })
  update(
    @Param('id') id: string,
    @CurrentUser() user: any,
    @Body() dto: UpdateProjectDto,
  ) {
    return this.projectsService.update(id, user.id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a project' })
  remove(@Param('id') id: string, @CurrentUser() user: any) {
    return this.projectsService.remove(id, user.id);
  }

  // Admin-only (2026-09-21): offers are Montra's internal working material,
  // generated automatically when the customer confirms the BOM
  // (ProjectsService.confirmBom). This route is now only the manual retry
  // path for admin — e.g. to regenerate after supplier listings changed.
  @Post(':id/generate-offers')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Regenerate supplier offers for a project (admin only)' })
  generateOffers(@Param('id') id: string, @CurrentUser() user: any) {
    // Ownership is verified inside the offers service (404 for non-owners);
    // the ADMIN role bypasses that check so admin can act on any project.
    return this.offersService.generateOffers(id, user.id, user.role);
  }

  // Admin-only (2026-09-21): this returned the awarded/ranked offers with the
  // full supplier identity and internal cost trail attached
  // (offers.service.ts::getOffers -> stripInternalOfferCosts, which keeps
  // `offer.supplier`). It has no customer-safe use — a customer's view of a
  // project's pricing is the one published ProjectQuote (GET
  // /projects/:id/quote), and GET /projects/:id returns no offers at all —
  // so getOffers now refuses any non-admin caller outright rather than
  // carrying a customer branch nobody reaches.
  @Get(':id/offers')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Get ranked supplier offers for a project (admin only)' })
  getOffers(@Param('id') id: string, @CurrentUser() user: any) {
    return this.offersService.getOffers(id, user.id, user.role);
  }

  @Post(':id/bom-items')
  @ApiOperation({ summary: 'Add a new BOM item to the project' })
  addBomItem(
    @Param('id') id: string,
    @CurrentUser() user: any,
    @Body() dto: CreateBomItemDto,
  ) {
    return this.projectsService.addBomItem(id, user.id, dto);
  }

  @Put(':id/bom-items/:bomItemId')
  @ApiOperation({ summary: 'Update a BOM item' })
  updateBomItem(
    @Param('id') id: string,
    @Param('bomItemId') bomItemId: string,
    @CurrentUser() user: any,
    @Body() dto: UpdateBomItemDto,
  ) {
    return this.projectsService.updateBomItem(id, user.id, bomItemId, dto);
  }

  @Delete(':id/bom-items/:bomItemId')
  @ApiOperation({ summary: 'Remove a BOM item from the project' })
  removeBomItem(
    @Param('id') id: string,
    @Param('bomItemId') bomItemId: string,
    @CurrentUser() user: any,
  ) {
    return this.projectsService.removeBomItem(id, user.id, bomItemId);
  }

  @Post(':id/confirm-bom')
  @ApiOperation({ summary: 'Confirm the BOM (required before generating offers)' })
  confirmBom(@Param('id') id: string, @CurrentUser() user: any) {
    return this.projectsService.confirmBom(id, user.id);
  }

  @Post(':id/unconfirm-bom')
  @ApiOperation({ summary: 'Unconfirm the BOM (allows editing again)' })
  unconfirmBom(@Param('id') id: string, @CurrentUser() user: any) {
    return this.projectsService.unconfirmBom(id, user.id);
  }

  @Get(':id/matching-items')
  @ApiOperation({ summary: 'Get items that match the project BOM requirements' })
  getMatchingItems(@Param('id') id: string, @CurrentUser() user: any) {
    return this.projectsService.getMatchingItems(id, user.id);
  }

  @Post(':id/accept-offer')
  @ApiOperation({
    summary:
      'Accept the Montra quotation and create the order (legacy path; any body offerId is ignored — which supplier fulfils it is admin-decided, see :id/quote/accept)',
  })
  acceptOffer(@Param('id') id: string, @CurrentUser() user: any, @Body() dto: AcceptProjectQuoteDto) {
    return this.projectsService.acceptOffer(id, user.id, dto.quoteId);
  }
}


