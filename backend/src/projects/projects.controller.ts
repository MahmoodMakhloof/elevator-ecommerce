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
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { BomPatternsService } from './bom-patterns.service';
import { managedAwardingGone } from './managed-awarding';

@ApiTags('projects')
@Controller('projects')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class ProjectsController {
  constructor(
    private readonly projectsService: ProjectsService,
    private readonly bomPatternsService: BomPatternsService,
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
  @ApiOperation({ summary: 'Get project with specs and BOM' })
  findOne(@Param('id') id: string, @CurrentUser() user: any) {
    return this.projectsService.findOne(id, user.id);
  }

  // Montra-managed awarding is removed (managed-awarding.ts, docs/ARCHIVE.md).
  // These stubs answer 410 for old app builds; delete them after one release.
  @Get(':id/orders')
  @ApiOperation({ summary: 'Retired (410): project orders were archived' })
  getProjectOrders(): never {
    throw managedAwardingGone();
  }

  @Get(':id/quote')
  @ApiOperation({ summary: 'Retired (410): Montra quotations were archived' })
  getQuote(): never {
    throw managedAwardingGone();
  }

  @Post(':id/quote/accept')
  @ApiOperation({ summary: 'Retired (410): convert the BOM to a tender instead' })
  acceptQuote(): never {
    throw managedAwardingGone();
  }

  @Post(':id/quote/reject')
  @ApiOperation({ summary: 'Retired (410)' })
  rejectQuote(): never {
    throw managedAwardingGone();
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

  @Post(':id/generate-offers')
  @ApiOperation({ summary: 'Retired (410)' })
  generateOffers(): never {
    throw managedAwardingGone();
  }

  @Get(':id/offers')
  @ApiOperation({ summary: 'Retired (410): supplier offers were archived' })
  getOffers(): never {
    throw managedAwardingGone();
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
  @ApiOperation({ summary: 'Mark the BOM as final (stamps bomConfirmedAt)' })
  confirmBom(@Param('id') id: string, @CurrentUser() user: any) {
    return this.projectsService.confirmBom(id, user.id);
  }

  @Post(':id/unconfirm-bom')
  @ApiOperation({ summary: 'Unconfirm the BOM (allows editing again)' })
  unconfirmBom(@Param('id') id: string, @CurrentUser() user: any) {
    return this.projectsService.unconfirmBom(id, user.id);
  }

  @Post(':id/accept-offer')
  @ApiOperation({ summary: 'Retired (410): convert the BOM to a tender instead' })
  acceptOffer(): never {
    throw managedAwardingGone();
  }
}


