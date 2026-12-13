import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { CatalogMatchService } from './catalog-match.service';
import { AccountLinkService } from './account-link.service';
import { RfqDraftsService } from './rfq-drafts.service';
import { CatalogMatchDto, CreateRfqDraftDto, LinkConfirmDto, LinkRevokeDto, LinkStartDto } from './dto/integration.dto';
import { CurrentIntegrationClient, IntegrationScopes } from './integration-scopes.decorator';
import { INTEGRATION_SCOPES as S } from './integration-scopes';
import type { IntegrationPrincipal } from './integration.types';

/** Machine-to-machine API (docs/INTEGRATION_API.md). Authenticated by `Authorization: Bearer mtr_…`, never by a user JWT. */
@ApiTags('integration')
@ApiBearerAuth()
@Controller('integration')
export class IntegrationController {
  constructor(
    private readonly match: CatalogMatchService,
    private readonly links: AccountLinkService,
    private readonly drafts: RfqDraftsService,
  ) {}

  @Post('catalog/match')
  @HttpCode(HttpStatus.OK)
  @IntegrationScopes(S.CATALOG_MATCH)
  @ApiOperation({ summary: 'Batch part lookup: ranked catalogue candidates with confidence + reason. Never returns suppliers.' })
  async catalogMatch(@Body() dto: CatalogMatchDto) {
    return { results: await this.match.matchBatch(dto.lines, dto.limit ?? 3) };
  }

  @Post('link/start')
  @HttpCode(HttpStatus.OK)
  @IntegrationScopes(S.LINK_MANAGE)
  @ApiOperation({ summary: 'Send a code to the marketplace account that owns this phone (same answer when none does)' })
  linkStart(@CurrentIntegrationClient() client: IntegrationPrincipal, @Body() dto: LinkStartDto, @Req() req: Request) {
    return this.links.start(client, dto, (req.ip as string | undefined) ?? null);
  }

  @Post('link/confirm')
  @HttpCode(HttpStatus.OK)
  @IntegrationScopes(S.LINK_MANAGE)
  @ApiOperation({ summary: 'Spend the code and create the link' })
  linkConfirm(@CurrentIntegrationClient() client: IntegrationPrincipal, @Body() dto: LinkConfirmDto) {
    return this.links.confirm(client, dto);
  }

  @Post('link/revoke')
  @HttpCode(HttpStatus.OK)
  @IntegrationScopes(S.LINK_MANAGE)
  @ApiOperation({ summary: 'Disconnect an external identity' })
  linkRevoke(@CurrentIntegrationClient() client: IntegrationPrincipal, @Body() dto: LinkRevokeDto) {
    return this.links.revokeByClient(client, dto);
  }

  @Post('rfq-drafts')
  @HttpCode(HttpStatus.OK)
  @IntegrationScopes(S.RFQ_DRAFT)
  @ApiOperation({ summary: 'Open a DRAFT quote request for a linked buyer; idempotent on externalRef. The buyer publishes it.' })
  createDraft(@CurrentIntegrationClient() client: IntegrationPrincipal, @Body() dto: CreateRfqDraftDto) {
    return this.drafts.create(client, dto);
  }

  @Get('rfq-drafts/:id')
  @IntegrationScopes(S.RFQ_READ)
  @ApiOperation({ summary: 'Status and offers summary (contact only for offers the buyer already revealed)' })
  getDraft(@CurrentIntegrationClient() client: IntegrationPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.drafts.get(client, id);
  }
}
