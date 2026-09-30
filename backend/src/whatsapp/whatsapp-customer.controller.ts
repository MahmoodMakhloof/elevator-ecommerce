import { Body, Controller, Delete, Get, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { WhatsAppLinkService } from './whatsapp-link.service';
import { TraderWhatsAppNotifyDto } from './dto/whatsapp.dto';

/**
 * The storefront "WhatsApp order updates" card. A customer links their own
 * phone by sending a short-lived code; every action is scoped to the caller.
 */
@ApiTags('Client WhatsApp')
@Controller('client/whatsapp')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('CUSTOMER')
@ApiBearerAuth()
export class WhatsAppCustomerController {
  constructor(private readonly link: WhatsAppLinkService) {}

  @Get()
  @ApiOperation({ summary: 'My WhatsApp link for order updates' })
  status(@CurrentUser('id') userId: string) {
    return this.link.getCustomerStatus(userId);
  }

  @Post('link-code')
  @ApiOperation({ summary: 'Issue a 15-minute code to send from my WhatsApp' })
  linkCode(@CurrentUser('id') userId: string) {
    return this.link.createCustomerLinkCode(userId);
  }

  @Patch()
  @ApiOperation({ summary: 'Turn WhatsApp order updates on/off (on requires a linked chat)' })
  setNotify(@CurrentUser('id') userId: string, @Body() dto: TraderWhatsAppNotifyDto) {
    return this.link.setCustomerNotify(userId, dto.notify);
  }

  @Delete()
  @ApiOperation({ summary: 'Unlink my WhatsApp' })
  unlink(@CurrentUser('id') userId: string) {
    return this.link.unlinkCustomer(userId);
  }
}
