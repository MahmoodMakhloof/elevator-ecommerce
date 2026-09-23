import { Injectable } from '@nestjs/common';
import { WhatsAppConfig } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export const CONFIG_ID = 'default';

export type WhatsAppConfigPatch = Partial<
  Pick<WhatsAppConfig, 'botEnabled' | 'notificationsEnabled' | 'dailyProactiveCap' | 'maxPerMinute' | 'handoffHours'>
>;

const CACHE_MS = 5_000;

/** The single `whatsapp_config` row (kill switches and caps). */
@Injectable()
export class WhatsAppConfigService {
  private cached: { value: WhatsAppConfig; at: number } | null = null;

  constructor(private readonly prisma: PrismaService) {}

  async get(): Promise<WhatsAppConfig> {
    if (this.cached && Date.now() - this.cached.at < CACHE_MS) return this.cached.value;
    const value = await this.prisma.whatsAppConfig.upsert({
      where: { id: CONFIG_ID },
      create: { id: CONFIG_ID },
      update: {},
    });
    this.cached = { value, at: Date.now() };
    return value;
  }

  async update(patch: WhatsAppConfigPatch): Promise<WhatsAppConfig> {
    const value = await this.prisma.whatsAppConfig.upsert({
      where: { id: CONFIG_ID },
      create: { id: CONFIG_ID, ...patch },
      update: patch,
    });
    // Kill switches must take effect on the very next tick.
    this.cached = { value, at: Date.now() };
    return value;
  }
}
