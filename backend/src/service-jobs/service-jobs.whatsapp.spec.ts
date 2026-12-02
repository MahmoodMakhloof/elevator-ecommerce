import { ServiceJobsScheduler } from './service-jobs.scheduler';
describe('provider WhatsApp fallback', () => {
  it('off without the template env; sends once and stamps otherwise; skips night', async () => {
    const sent: any[] = []; const stamped: string[] = [];
    let where: any = null;
    const prisma: any = { serviceJobDispatch: {
      findMany: async (a: any) => { where = a.where; return [
        { id: 'd1', provider: { country: { timezone: 'Africa/Cairo' }, user: { loginPhone: '+201001234567', phone: null, whatsappPhone: null, locale: 'ar' } },
          job: { id: 'j1', category: { nameAr: 'لف وإصلاح المواتير', nameEn: 'Motor rewinding', translations: null }, city: null, region: { nameAr: 'المنوفية', nameEn: 'Menoufia' }, country: { nameAr: 'مصر', nameEn: 'Egypt' } } },
      ]; },
      update: async (a: any) => { stamped.push(a.where.id); },
    } };
    const wa: any = { sendTemplate: async (chat: string, tpl: any) => { sent.push([chat, tpl]); return { id: null }; } };
    const geo: any = { countries: async () => [{ code: 'EG', timezone: 'Africa/Cairo' }] };
    const s = new ServiceJobsScheduler(prisma, {} as any, {} as any, {} as any, {} as any, wa, { enabled: true } as any, geo);
    const saved = process.env.SERVICE_JOB_WA_TEMPLATE;
    delete process.env.SERVICE_JOB_WA_TEMPLATE;
    expect(await s.providerWhatsAppFallback(new Date('2026-11-30T10:00:00Z'))).toBe(0);
    process.env.SERVICE_JOB_WA_TEMPLATE = 'montra_service_job';
    expect(await s.providerWhatsAppFallback(new Date('2026-11-30T10:00:00Z'))).toBe(1);
    expect(sent[0][1].name).toBe('montra_service_job');
    expect(sent[0][1].buttonParam).toBe('j1');
    expect(sent[0][1].params[0]).toBe('لف وإصلاح المواتير');
    expect(stamped).toEqual(['d1']);
    expect(where.seenAt).toBe(null);
    // 23:30 Cairo: quiet hours, nothing sent, not stamped.
    expect(await s.providerWhatsAppFallback(new Date('2026-11-30T21:30:00Z'))).toBe(0);
    expect(stamped).toEqual(['d1']);
    if (saved === undefined) delete process.env.SERVICE_JOB_WA_TEMPLATE;
    else process.env.SERVICE_JOB_WA_TEMPLATE = saved;
  });
});
