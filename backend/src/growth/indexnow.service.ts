import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { CronLockService } from '../common/cron-lock.service';
import { INDEXNOW_ENDPOINT, changedSince, hostOf, indexNowMessage, readSitemap } from './indexnow';

/** A little over a day, so a run that starts late misses nothing. */
const WINDOW_MS = 26 * 60 * 60_000;
const TIMEOUT_MS = 30_000;
/** How long the site gets to write a fresh sitemap behind an old one. */
const FRESH_MS = 15_000;

/** Once a day: the pages the sitemap says changed since yesterday are sent to IndexNow. Off outside the live site. */
@Injectable()
export class IndexNowService {
  private readonly logger = new Logger(IndexNowService.name);

  constructor(private readonly cronLock: CronLockService) {}

  @Cron('40 4 * * *', { name: 'indexnow-daily', timeZone: 'Africa/Cairo' })
  async daily() {
    if (process.env.NODE_ENV !== 'production') return null;
    return this.cronLock.withLock('indexnow-daily', 10 * 60_000, () => this.send());
  }

  /** How many pages were sent. Search engines being away is no error of ours: it is logged and the next day tries again. */
  async send(now = new Date()): Promise<number> {
    const site = (process.env.FRONTEND_CLIENT_URL?.trim() || 'https://montralift.com').replace(/\/+$/, '');
    try {
      const sitemap = await this.freshSitemap(site);
      const urls = changedSince(readSitemap(sitemap), new Date(now.getTime() - WINDOW_MS), hostOf(site) ?? '');
      if (!urls.length) return 0;
      const res = await fetch(INDEXNOW_ENDPOINT, {
        method: 'POST',
        headers: { 'content-type': 'application/json; charset=utf-8' },
        body: JSON.stringify(indexNowMessage(site, urls)),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!res.ok) throw new Error(`IndexNow answered ${res.status}`);
      this.logger.log(`IndexNow: ${urls.length} changed pages sent`);
      return urls.length;
    } catch (err) {
      this.logger.warn(`IndexNow: nothing sent: ${((err as Error)?.message ?? 'error').slice(0, 200)}`);
      return 0;
    }
  }

  protected wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

  /** The site answers with the copy it has while it writes the new one, so an old answer is asked for again. */
  private async freshSitemap(site: string): Promise<string> {
    for (let left = 2; ; left--) {
      const res = await fetch(`${site}/sitemap.xml`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (!res.ok) throw new Error(`sitemap answered ${res.status}`);
      if (res.headers.get('x-nextjs-cache') !== 'STALE' || !left) return res.text();
      await this.wait(FRESH_MS);
    }
  }
}
