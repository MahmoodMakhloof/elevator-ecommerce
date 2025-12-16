import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';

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
    const validSettings = settings.filter((s) => s && typeof s.key === 'string');
    if (validSettings.length === 0) {
      return [];
    }

    const updates = validSettings.map((s) =>
      this.prisma.companySetting.upsert({
        where: { key: s.key },
        update: { value: s.value },
        create: { key: s.key, value: s.value },
      }),
    );

    try {
      return await this.prisma.$transaction(updates);
    } catch (error) {
      // Surface a 400 to the client instead of a 500 if invalid data slips through
      throw new BadRequestException('Invalid settings payload');
    }
  }

  async deleteSetting(key: string) {
    await this.getSetting(key);
    return this.prisma.companySetting.delete({
      where: { key },
    });
  }

  // Hero Section
  async getHeroSection() {
    const hero = await this.prisma.heroSection.findFirst();
    if (!hero) {
      return {
        slogan: 'مونترا… حل واحد لكل احتياجات المصاعد.',
        description: '',
        bannerImage: '',
        ctaText: 'استكشف المزيد',
        ctaUrl: '/marketplace',
        isActive: true,
      };
    }
    return hero;
  }

  async updateHeroSection(data: any) {
    const existing = await this.prisma.heroSection.findFirst();

    if (existing) {
      return this.prisma.heroSection.update({
        where: { id: existing.id },
        data,
      });
    }

    return this.prisma.heroSection.create({
      data: {
        slogan: data.slogan || 'مونترا… حل واحد لكل احتياجات المصاعد.',
        ...data,
      },
    });
  }

  // Marketplace Settings
  async getMarketplaceSettings() {
    const settings = await this.prisma.marketplaceSetting.findFirst();
    if (!settings) {
      return {
        featuredProductsIds: [],
        bestSellerCategoryId: '',
        newArrivalsCount: 6,
        showMarketplaceSection: true,
        marketplaceCta: 'تصفح المتجر',
      };
    }
    return settings;
  }

  async updateMarketplaceSettings(data: any) {
    const existing = await this.prisma.marketplaceSetting.findFirst();

    if (existing) {
      return this.prisma.marketplaceSetting.update({
        where: { id: existing.id },
        data,
      });
    }

    return this.prisma.marketplaceSetting.create({
      data: {
        showMarketplaceSection: true,
        newArrivalsCount: 6,
        ...data,
      },
    });
  }
}
