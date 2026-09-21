import { Body, Controller, Delete, Get, NotFoundException, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { WhatsAppLinkService } from './whatsapp-link.service';
import { TraderWhatsAppNotifyDto } from './dto/whatsapp.dto';

/**
 * The trader portal's "WhatsApp notifications" card. The portal serves both
 * suppliers and cabin manufacturers (its canUsePortal() rule), so both roles
 * are admitted, each scoped to their own TraderProfile.
 */
@ApiTags('traders')
@Controller('trader/whatsapp')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('TRADER', 'CABIN_MANUFACTURER')
@ApiBearerAuth()
export class WhatsAppTraderController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly link: WhatsAppLinkService,
  ) {}

  private async traderId(userId: string): Promise<string> {
    const trader = await this.prisma.traderProfile.findUnique({ where: { userId }, select: { id: true } });
    if (!trader) throw new NotFoundException('Trader profile not found');
    return trader.id;
  }

  @Get()
  @ApiOperation({ summary: 'My WhatsApp notification link' })
  async status(@CurrentUser('id') userId: string) {
    return this.link.getStatus(await this.traderId(userId));
  }

  @Post('link-code')
  @ApiOperation({ summary: 'Issue a 15-minute code to send from my WhatsApp' })
  async linkCode(@CurrentUser('id') userId: string) {
    return this.link.createLinkCode(await this.traderId(userId));
  }

  @Patch()
  @ApiOperation({ summary: 'Turn WhatsApp notifications on/off (on requires a linked chat)' })
  async setNotify(@CurrentUser('id') userId: string, @Body() dto: TraderWhatsAppNotifyDto) {
    return this.link.setNotify(await this.traderId(userId), dto.notify);
  }

  @Delete()
  @ApiOperation({ summary: 'Unlink my WhatsApp' })
  async unlink(@CurrentUser('id') userId: string) {
    return this.link.unlink(await this.traderId(userId));
  }
}
