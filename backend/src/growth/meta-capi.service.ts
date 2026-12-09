import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { buildLeadPayload, LeadInput } from './meta-capi';

export type CapiResult = 'sent' | 'skipped' | 'failed';

/**
 * Sends «Lead» to Meta's Conversions API. Configured from the server environment
 * only (META_PIXEL_ID, META_CAPI_TOKEN, optional META_CAPI_TEST_EVENT_CODE and
 * META_GRAPH_VERSION); the admin switch `growth.metaCapiEnabled` turns it off.
 * Fails silently (a lead must never fail because Meta is slow) and never logs the token.
 */
@Injectable()
export class MetaCapiService {
  private readonly logger = new Logger(MetaCapiService.name);

  constructor(private readonly prisma: PrismaService) {}

  private config() {
    const pixelId = process.env.META_PIXEL_ID?.trim();
    const token = process.env.META_CAPI_TOKEN?.trim();
    if (!pixelId || !token || !/^\d{5,20}$/.test(pixelId)) return null;
    return {
      pixelId,
      token,
      test: process.env.META_CAPI_TEST_EVENT_CODE?.trim() || null,
      version: /^v\d+\.\d+$/.test(process.env.META_GRAPH_VERSION?.trim() ?? '') ? process.env.META_GRAPH_VERSION!.trim() : 'v21.0',
    };
  }

  private async switchedOn(): Promise<boolean> {
    try {
      const row = await this.prisma.systemSetting.findUnique({ where: { key: 'growth.metaCapiEnabled' }, select: { value: true } });
      return row?.value !== '0';
    } catch {
      return true;
    }
  }

  async sendLead(input: LeadInput, fetchImpl: typeof fetch = fetch): Promise<CapiResult> {
    const cfg = this.config();
    if (!cfg || !(await this.switchedOn())) return 'skipped';
    const body = JSON.stringify(buildLeadPayload(input, cfg.test));
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 4_000);
    try {
      // The token travels in the query string (Meta's API); it is never logged below.
      const res = await fetchImpl(`https://graph.facebook.com/${cfg.version}/${cfg.pixelId}/events?access_token=${encodeURIComponent(cfg.token)}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body,
        signal: ctrl.signal,
      });
      if (!res.ok) {
        this.logger.warn(`Meta CAPI Lead refused: HTTP ${res.status}`);
        return 'failed';
      }
      return 'sent';
    } catch (err) {
      this.logger.warn(`Meta CAPI Lead failed: ${(err as Error)?.name ?? 'error'}`);
      return 'failed';
    } finally {
      clearTimeout(timer);
    }
  }
}
