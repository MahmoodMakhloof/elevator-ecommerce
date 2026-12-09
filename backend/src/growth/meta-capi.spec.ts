import { createHash } from 'crypto';
import { buildLeadPayload, cleanEventId, hashEmail, hashPhone } from './meta-capi';
import { MetaCapiService } from './meta-capi.service';

const sha = (s: string) => createHash('sha256').update(s).digest('hex');

describe('Meta CAPI payload', () => {
  it('hashes phone (digits only) and e-mail (lowercased) with SHA-256 and never sends them raw', () => {
    expect(hashPhone('+20 100 123 4567')).toBe(sha('201001234567'));
    expect(hashEmail('  A@B.com ')).toBe(sha('a@b.com'));
    const p = buildLeadPayload({ eventId: 'evt_12345678', eventTimeSec: 1, phone: '+201001234567', email: 'a@b.com', countryCode: 'EG' });
    const json = JSON.stringify(p);
    expect(json).not.toContain('201001234567');
    expect(json).not.toContain('a@b.com');
    expect(p.data[0].event_name).toBe('Lead');
    expect(p.data[0].event_id).toBe('evt_12345678');
    expect(p.data[0].action_source).toBe('website');
  });
  it('adds test_event_code only when given; validates the event id', () => {
    expect(buildLeadPayload({ eventId: 'evt_12345678', eventTimeSec: 1 }).test_event_code).toBeUndefined();
    expect(buildLeadPayload({ eventId: 'evt_12345678', eventTimeSec: 1 }, 'TEST1').test_event_code).toBe('TEST1');
    expect(cleanEventId('short')).toBeNull();
    expect(cleanEventId('evt_12345678')).toBe('evt_12345678');
  });
});

describe('MetaCapiService', () => {
  const prisma = { systemSetting: { findUnique: jest.fn().mockResolvedValue(null) } } as any;
  const env = { ...process.env };
  afterEach(() => {
    process.env = { ...env };
    jest.clearAllMocks();
  });
  const input = { eventId: 'evt_12345678', eventTimeSec: 1, phone: '+201001234567' };

  it('skips quietly when not configured', async () => {
    delete process.env.META_PIXEL_ID;
    delete process.env.META_CAPI_TOKEN;
    const f = jest.fn();
    expect(await new MetaCapiService(prisma).sendLead(input, f as any)).toBe('skipped');
    expect(f).not.toHaveBeenCalled();
  });

  it('posts the hashed event with the test code, and reports sent', async () => {
    process.env.META_PIXEL_ID = '123456789';
    process.env.META_CAPI_TOKEN = 'secret-token';
    process.env.META_CAPI_TEST_EVENT_CODE = 'TEST9';
    const f = jest.fn().mockResolvedValue({ ok: true, status: 200 });
    expect(await new MetaCapiService(prisma).sendLead(input, f as any)).toBe('sent');
    const [url, init] = f.mock.calls[0];
    expect(url).toContain('/123456789/events');
    const body = JSON.parse(init.body);
    expect(body.test_event_code).toBe('TEST9');
    expect(init.body).not.toContain('201001234567');
  });

  it('fails silently (no throw, token never logged) on errors', async () => {
    process.env.META_PIXEL_ID = '123456789';
    process.env.META_CAPI_TOKEN = 'secret-token';
    const svc = new MetaCapiService(prisma);
    const warn = jest.spyOn((svc as any).logger, 'warn').mockImplementation(() => undefined);
    expect(await svc.sendLead(input, jest.fn().mockRejectedValue(new Error('boom secret-token')) as any)).toBe('failed');
    expect(await svc.sendLead(input, jest.fn().mockResolvedValue({ ok: false, status: 400 }) as any)).toBe('failed');
    expect(JSON.stringify(warn.mock.calls)).not.toContain('secret-token');
  });

  it('honours the admin switch', async () => {
    process.env.META_PIXEL_ID = '123456789';
    process.env.META_CAPI_TOKEN = 'secret-token';
    const off = { systemSetting: { findUnique: jest.fn().mockResolvedValue({ value: '0' }) } } as any;
    const f = jest.fn();
    expect(await new MetaCapiService(off).sendLead(input, f as any)).toBe('skipped');
    expect(f).not.toHaveBeenCalled();
  });
});
