import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class SettingsService {
  constructor(private prisma: PrismaService) {}

  async getSetting(key: string) {
    const setting = await this.prisma.companySetting.findUnique({
      where: { key },
    });

    if (!setting) {
      throw new NotFoundException(`Setting "${key}" not found`);
    }

    return setting;
  }

  async getSettings(keys?: string[]) {
    if (keys && keys.length > 0) {
      return this.prisma.companySetting.findMany({
        where: { key: { in: keys } },
      });
    }

    return this.prisma.companySetting.findMany();
  }

  async setSetting(key: string, value: string) {
    return this.prisma.companySetting.upsert({
      where: { key },
      update: { value },
      create: { key, value },
    });
  }

  async setMultipleSettings(settings: Array<{ key: string; value: string }>) {
    // Guard against invalid input reaching Prisma
    if (!settings || !Array.isArray(settings)) {
      throw new BadRequestException('Settings must be an array');
    }

    if (settings.length === 0) {
      throw new BadRequestException('No settings provided');
    }

    // Validate and filter settings
    const validSettings = settings.filter((s) => {
      if (!s || typeof s !== 'object') {
        return false;
      }
      if (typeof s.key !== 'string' || s.key.trim() === '') {
        return false;
      }
      return true;
    });

    if (validSettings.length === 0) {
      throw new BadRequestException('No valid settings found. All settings must have a valid key.');
    }

    // Create upsert operations for each setting
    const updates = validSettings.map((s) =>
      this.prisma.companySetting.upsert({
        where: { key: s.key.trim() },
        update: {
          value: s.value !== undefined && s.value !== null ? String(s.value) : '',
          updatedAt: new Date(),
        },
        create: {
          key: s.key.trim(),
          value: s.value !== undefined && s.value !== null ? String(s.value) : '',
        },
      }),
    );

    try {
      // Execute all updates in a transaction
      const result = await this.prisma.$transaction(updates);
      return result;
    } catch (error: any) {
      // Log the error for debugging
      console.error('Error saving company settings:', error);

      // Surface a 400 to the client instead of a 500 if invalid data slips through
      if (error.code === 'P2002') {
        // Unique constraint violation (shouldn't happen with upsert, but handle it)
        throw new BadRequestException(`Setting key conflict: ${error.meta?.target}`);
      }

      throw new BadRequestException(
        `Failed to save settings: ${error?.message || 'Database error'}`
      );
    }
  }

  async deleteSetting(key: string) {
    await this.getSetting(key);
    return this.prisma.companySetting.delete({
      where: { key },
    });
  }

  /**
   * Get company information from settings with fallback values
   * Used for generating HTML templates (invoices, delivery notes, etc.)
   */
  async getCompanyInfo() {
    const keys = [
      'company.name',
      'company.tagline',
      'company.logo',
      'company.website',
      // Canonical contact keys, owned by the settings screen's contact tab.
      'contact.phonePrimary',
      'contact.email',
      'contact.address',
      // Legacy keys kept as a fallback: installations that filled these in
      // before the contact tab existed must keep their invoice headers.
      'company.phone',
      'company.email',
      'company.address',
    ];

    const settings = await this.getSettings(keys);
    const settingsMap = new Map(settings.map(s => [s.key, s.value]));
    const firstOf = (...candidates: string[]): string | undefined =>
      candidates.map(k => settingsMap.get(k)?.trim()).find(v => v);

    // Defaults are placeholders branded for Montra (montralift.com); admins can
    // override any of these in company settings.
    return {
      name: settingsMap.get('company.name') || 'Montra',
      tagline:
        settingsMap.get('company.tagline') || 'سوق قطع غيار وتجهيزات المصاعد',
      logo: settingsMap.get('company.logo') || '',
      phone:
        firstOf('contact.phonePrimary', 'company.phone') || '+20 100 000 0000',
      email:
        firstOf('contact.email', 'company.email') || 'support@montralift.com',
      website: settingsMap.get('company.website') || 'montralift.com',
      address:
        firstOf('contact.address', 'company.address') ||
        'القاهرة، جمهورية مصر العربية',
    };
  }
}
