import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { SuperAdminGuard } from '../common/guards/super-admin.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { IntegrationClientsService } from './integration-clients.service';
import { CreateIntegrationClientDto, DeliveriesQueryDto, UpdateIntegrationClientDto } from './dto/integration.dto';
import { ALL_INTEGRATION_SCOPES, INTEGRATION_EVENTS } from './integration-scopes';

/** Super-admin: integration clients, deliveries and the audit trail (frontend-admin → Superadmin → Integrations). */
@ApiTags('Superadmin')
@ApiBearerAuth()
@Controller('superadmin/integration')
@UseGuards(JwtAuthGuard, SuperAdminGuard)
export class IntegrationAdminController {
  constructor(private readonly clients: IntegrationClientsService) {}

  @Get('meta')
  meta() {
    return { scopes: ALL_INTEGRATION_SCOPES, events: INTEGRATION_EVENTS };
  }

  @Get('clients')
  list() {
    return this.clients.list();
  }

  @Post('clients')
  @ApiOperation({ summary: 'Create a client. The API key and webhook secret are returned ONCE.' })
  create(@Body() dto: CreateIntegrationClientDto, @CurrentUser() user: { id: string; email?: string }) {
    return this.clients.create(dto, user);
  }

  @Patch('clients/:id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateIntegrationClientDto, @CurrentUser() user: { id: string; email?: string }) {
    return this.clients.update(id, dto, user);
  }

  @Post('clients/:id/rotate-key')
  @HttpCode(200)
  rotateKey(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: { id: string; email?: string }) {
    return this.clients.rotateKey(id, user);
  }

  @Post('clients/:id/rotate-webhook-secret')
  @HttpCode(200)
  rotateWebhookSecret(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: { id: string; email?: string }) {
    return this.clients.rotateWebhookSecret(id, user);
  }

  @Get('deliveries')
  deliveries(@Query() q: DeliveriesQueryDto) {
    return this.clients.deliveries(q);
  }

  @Post('deliveries/:id/retry')
  @HttpCode(200)
  retry(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: { id: string; email?: string }) {
    return this.clients.retryDelivery(id, user);
  }

  @Get('audit')
  audit(@Query('clientId') clientId?: string, @Query('page') page?: string) {
    return this.clients.auditLog({ clientId, page: page ? Number(page) : 1 });
  }
}
