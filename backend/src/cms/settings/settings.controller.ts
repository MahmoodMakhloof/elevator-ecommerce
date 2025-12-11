import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import { SettingsService } from './settings.service';
import { JwtAuthGuard } from 'src/common/guards/jwt-auth.guard';
import { RolesGuard } from 'src/common/guards/roles.guard';
import { Roles } from 'src/common/decorators/roles.decorator';

@Controller('cms/settings')
export class SettingsController {
  constructor(private settingsService: SettingsService) {}

  @Get('all')
  getAllSettings() {
    return this.settingsService.getSettings();
  }

  @Get('keys')
  getSettingsByKeys(@Query('keys') keys: string) {
    const keyArray = keys ? keys.split(',') : [];
    return this.settingsService.getSettings(keyArray);
  }

  @Get(':key')
  getSetting(@Query('key') key: string) {
    return this.settingsService.getSetting(key);
  }

  @Post(':key')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  setSetting(@Query('key') key: string, @Body('value') value: string) {
    return this.settingsService.setSetting(key, value);
  }

  @Post('batch')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  setMultipleSettings(@Body() settings: Array<{ key: string; value: string }>) {
    return this.settingsService.setMultipleSettings(settings);
  }

  // Hero Section
  @Get('hero/section')
  getHeroSection() {
    return this.settingsService.getHeroSection();
  }

  @Patch('hero/section')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  updateHeroSection(@Body() data: any) {
    return this.settingsService.updateHeroSection(data);
  }

  // Marketplace Settings
  @Get('marketplace/settings')
  getMarketplaceSettings() {
    return this.settingsService.getMarketplaceSettings();
  }

  @Patch('marketplace/settings')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  updateMarketplaceSettings(@Body() data: any) {
    return this.settingsService.updateMarketplaceSettings(data);
  }
}
