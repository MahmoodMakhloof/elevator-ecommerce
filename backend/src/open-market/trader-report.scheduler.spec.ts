import { TraderMonthlyReportScheduler } from './trader-report.scheduler';
import { resetQuietWindowCache } from '../common/quiet-hours';

// 10:00 Cairo on 1 Dec 2026 (UTC+2): due with day 1 / hour 10, outside quiet hours.
const NOW = new Date('2026-12-01T08:00:00Z');

const SETTINGS = {
  'growth.traderReportEnabled': 1,
  'growth.traderReportDay': 1,
  'growth.traderReportHour': 10,
  'growth.traderReportMinReceived': 2,
  'growth.traderReportMissedLimit': 20,
};

function report(over: Record<string, unknown> = {}) {
  return {
    month: '2026-11',
    received: 5,
    seen: 4,
    replied: 3,
    declined: 1,
    chosen: 1,
    responseMinutes: 12,
    replyRate: 60,
    missedCount: 1,
    missed: [],
    rank: { rank: 2, of: 7 },
    ...over,
  };
}

function setup(opts: {
  traders: Array<{ id: string; monthlyReportOptOut?: boolean; email?: string | null; locale?: string }>;
  reports?: Record<string, ReturnType<typeof report> | null>;
  whatsappEnabled?: boolean;
  waTemplate?: string;
  mailConfigured?: boolean;
  settings?: Partial<typeof SETTINGS>;
}) {
  const claimed = new Set<string>();
  const claims: any[] = [];
  const notices: any[] = [];
  const prisma: any = {
    systemSetting: { findMany: jest.fn(async () => []) },
    traderProfile: {
      findMany: jest.fn(async () =>
        opts.traders.map((t) => ({
          id: t.id,
          monthlyReportOptOut: !!t.monthlyReportOptOut,
          user: { email: t.email ?? null, locale: t.locale ?? 'ar' },
        })),
      ),
    },
    traderMonthlyReport: {
      create: jest.fn(async ({ data }: any) => {
        const k = `${data.traderId}|${data.month}`;
        if (claimed.has(k)) throw Object.assign(new Error('dup'), { code: 'P2002' });
        claimed.add(k);
        claims.push(data);
        return data;
      }),
    },
    notification: {
      create: jest.fn(async ({ data }: any) => {
        notices.push(data);
        return { id: `n${notices.length}`, ...data };
      }),
    },
  };
  const cronLock: any = { withLock: jest.fn(async (_n: string, _ms: number, fn: () => Promise<unknown>) => fn()) };
  const geo: any = { countries: jest.fn(async () => [{ code: 'EG', timezone: 'Africa/Cairo' }]) };
  const reports: any = {
    settings: jest.fn(async () => ({ ...SETTINGS, ...(opts.settings ?? {}) })),
    report: jest.fn(async (id: string) => (opts.reports && id in opts.reports ? opts.reports[id] : report())),
  };
  const env: any = { enabled: !!opts.whatsappEnabled };
  const mail: any = { isConfigured: !!opts.mailConfigured, send: jest.fn(async () => ({ sent: true })) };
  if (opts.waTemplate) process.env.WA_TPL_TRADER_MONTHLY = opts.waTemplate;
  else delete process.env.WA_TPL_TRADER_MONTHLY;
  const s = new TraderMonthlyReportScheduler(prisma, cronLock, geo, reports, env, mail);
  return { s, prisma, claims, notices, mail, reports };
}

describe('TraderMonthlyReportScheduler', () => {
  beforeEach(() => resetQuietWindowCache());

  it('sends last month once per trader: in-app notice with the numbers, marker claimed first', async () => {
    const { s, claims, notices } = setup({ traders: [{ id: 't1' }] });
    expect(await s.runOnce(NOW)).toBe(1);
    expect(claims).toEqual([{ traderId: 't1', month: '2026-11', status: 'SENT', channels: '', received: 5, replied: 3 }]);
    expect(notices).toHaveLength(1);
    expect(notices[0].traderId).toBe('t1');
    expect(notices[0].metadata.kind).toBe('market.monthly.report');
    expect(notices[0].metadata.monthlyReport).toBe(true);
    expect(notices[0].message).toContain('5');
    expect(notices[0].message).toContain('2/7');
    // a second run (or a second worker) finds the marker: nothing more
    await s.runOnce(NOW);
    expect(notices).toHaveLength(1);
  });

  it('records opt-out and low activity without sending', async () => {
    const { s, claims, notices } = setup({
      traders: [{ id: 'out', monthlyReportOptOut: true }, { id: 'low' }],
      reports: { low: report({ received: 1, replied: 0 }) },
    });
    await s.runOnce(NOW);
    expect(notices).toHaveLength(0);
    expect(claims.map((c) => [c.traderId, c.status])).toEqual([
      ['out', 'SKIPPED_OPT_OUT'],
      ['low', 'SKIPPED_LOW'],
    ]);
  });

  it('WhatsApp on with an approved template: channel whatsapp, no email', async () => {
    const { s, claims, mail } = setup({ traders: [{ id: 't1', email: 'a@b.c' }], whatsappEnabled: true, waTemplate: 'montra_trader_monthly', mailConfigured: true });
    await s.runOnce(NOW);
    expect(claims[0].channels).toBe('whatsapp');
    expect(mail.send).not.toHaveBeenCalled();
  });

  it('WhatsApp off: email fallback in the trader language when the account has one', async () => {
    const { s, claims, mail } = setup({ traders: [{ id: 't1', email: 'a@b.c', locale: 'en' }], mailConfigured: true });
    await s.runOnce(NOW);
    expect(claims[0].channels).toBe('email');
    expect(mail.send).toHaveBeenCalledTimes(1);
    const msg = (mail.send as jest.Mock).mock.calls[0][0];
    expect(msg.to).toBe('a@b.c');
    expect(msg.subject).toContain('2026-11');
    expect(msg.text).toContain('You received 5 requests');
  });

  it('not due before the local send hour, in quiet hours, or when disabled', async () => {
    const early = setup({ traders: [{ id: 't1' }] });
    expect(await early.s.runOnce(new Date('2026-12-01T07:00:00Z'))).toBe(0); // 09:00 Cairo
    const night = setup({ traders: [{ id: 't1' }] });
    expect(await night.s.runOnce(new Date('2026-12-05T22:30:00Z'))).toBe(0); // 00:30 Cairo, quiet
    const off = setup({ traders: [{ id: 't1' }], settings: { 'growth.traderReportEnabled': 0 } });
    expect(await off.s.runOnce(NOW)).toBe(0);
    expect(off.prisma.traderProfile.findMany).not.toHaveBeenCalled();
  });

  it('a deleted trader (no report) is not marked', async () => {
    const { s, claims } = setup({ traders: [{ id: 'gone' }], reports: { gone: null } });
    await s.runOnce(NOW);
    expect(claims).toHaveLength(0);
  });
});
