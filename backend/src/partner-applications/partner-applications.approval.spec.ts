import { PartnerApplicationsService } from './partner-applications.service';
import { shouldAutoApprove, temporaryPassword } from './partner-application.util';
import { APPROVED_NOTICE_LINK, credentialsText, noticeHtml, approvedNotice } from './partner-application.notices';
import { issuePhoneProof } from '../auth/otp/phone-proof';
import { randomInt } from 'crypto';

process.env.JWT_SECRET = process.env.JWT_SECRET || 'x'.repeat(64);

const base = {
  id: 'pa1', reference: 'PA-ABC234', kind: 'SUPPLIER', companyName: 'Acme', contactName: 'Ali',
  phone: '+201012345678', email: null, countryCode: 'EG', governorate: 'القاهرة', city: null,
  commercialRecord: null, specialties: null, categoryIds: null, servedCountries: null,
  status: 'NEW', adminNotes: null, traderId: null,
};

function setup(app: any, opts: { autoSetting?: string | null } = {}) {
  const prisma: any = {
    partnerApplication: {
      findUnique: jest.fn().mockResolvedValue(app),
      findFirst: jest.fn().mockResolvedValue(null),
      create: jest.fn(async ({ data }: any) => ({ ...base, ...data, id: 'pa-new' })),
      update: jest.fn(async ({ data }: any) => ({ ...app, ...data })),
    },
    category: { findMany: jest.fn().mockResolvedValue([]) },
    user: { findMany: jest.fn().mockResolvedValue([]) },
    systemSetting: {
      findMany: jest.fn().mockResolvedValue(
        opts.autoSetting === undefined || opts.autoSetting === null ? [] : [{ key: 'partners.autoApproveSuppliers', value: opts.autoSetting }],
      ),
    },
  };
  const notifications = { create: jest.fn().mockResolvedValue({}) };
  const traderAccounts = {
    createTrader: jest.fn().mockResolvedValue({ traderProfile: { id: 't1' }, user: { loginPhone: '+201012345678' }, warnings: [] }),
  };
  const mail = { send: jest.fn().mockResolvedValue({ sent: true }) };
  const svc = new PartnerApplicationsService(prisma, notifications as any, traderAccounts as any, {} as any, mail as any);
  return { svc, prisma, notifications, traderAccounts, mail };
}

describe('partner approval while OTP may be down (email + temporary password)', () => {
  it('temporaryPassword: 16 chars, every class present, no look-alikes', () => {
    for (let i = 0; i < 50; i++) {
      const pw = temporaryPassword((n) => randomInt(n));
      expect(pw).toHaveLength(16);
      expect(pw).toMatch(/[A-Z]/);
      expect(pw).toMatch(/[a-z]/);
      expect(pw).toMatch(/[2-9]/);
      expect(pw).toMatch(/[@#%+=!?]/);
      expect(/[0O1lI]/.test(pw)).toBe(false);
    }
  });

  it('an email given in the approve dialog gets the account, a temporary password and one email; in-app never carries it', async () => {
    const { svc, traderAccounts, mail, notifications, prisma } = setup(base);
    const out = await svc.approve('pa1', { email: 'owner@acme.test' } as any, 'admin1');
    const created = traderAccounts.createTrader.mock.calls[0][0];
    expect(created.email).toBe('owner@acme.test');
    expect(typeof created.password).toBe('string');
    expect(created.password.length).toBe(16);
    expect(mail.send).toHaveBeenCalledTimes(1);
    const sent = mail.send.mock.calls[0][0];
    expect(sent.to).toBe('owner@acme.test');
    expect(sent.text).toContain(created.password);
    expect(sent.html).toContain(created.password);
    const inApp = notifications.create.mock.calls[0][0];
    expect(inApp.message.includes(created.password)).toBe(false);
    expect(inApp.link).toBe(APPROVED_NOTICE_LINK);
    expect(out).toMatchObject({ loginEmail: 'owner@acme.test', temporaryPasswordEmailed: true });
    expect(JSON.stringify(out).includes(created.password)).toBe(false);
    expect(prisma.partnerApplication.update.mock.calls[0][0].data).toMatchObject({ email: 'owner@acme.test', reviewedById: 'admin1' });
  });

  it('no email anywhere: phone-only account, no password, no email', async () => {
    const { svc, traderAccounts, mail } = setup(base);
    const out = await svc.approve('pa1', {} as any, 'admin1');
    expect(traderAccounts.createTrader.mock.calls[0][0].password).toBeUndefined();
    expect(mail.send).not.toHaveBeenCalled();
    expect(out.temporaryPasswordEmailed).toBe(false);
  });

  it('mail service down: approval still succeeds and reports the password was not emailed', async () => {
    const { svc, mail } = setup(base);
    mail.send.mockResolvedValue({ sent: false, reason: 'SMTP is not configured' });
    const out = await svc.approve('pa1', { email: 'a@b.test' } as any, 'admin1');
    expect(out.temporaryPasswordEmailed).toBe(false);
  });

  it('email texts are MSA and carry the password only in the credentials paragraph', () => {
    const c = { email: 'a@b.test', temporaryPassword: 'Ab3@Ab3@Ab3@Ab3@' };
    expect(credentialsText(c)).toContain('Ab3@Ab3@Ab3@Ab3@');
    expect(noticeHtml(approvedNotice({ reference: 'PA-1' }), true, c)).toContain('<b dir="ltr"');
    expect(approvedNotice({ reference: 'PA-1' }).body).toContain('سجّل الدخول');
  });
});

describe('auto-approve of phone-verified supplier applications (partners.autoApproveSuppliers)', () => {
  const dto = (extra: any = {}) => ({
    kind: 'SUPPLIER', companyName: 'Acme', contactName: 'Ali', phone: '+201012345678', countryCode: 'EG', governorate: 'القاهرة', ...extra,
  });

  it('shouldAutoApprove: suppliers with a proven phone only, and only when the setting is on', () => {
    expect(shouldAutoApprove({ kind: 'SUPPLIER', phoneVerified: true, settingOn: true })).toBe(true);
    expect(shouldAutoApprove({ kind: 'CABIN_FACTORY', phoneVerified: true, settingOn: true })).toBe(false);
    expect(shouldAutoApprove({ kind: 'SUPPLIER', phoneVerified: false, settingOn: true })).toBe(false);
    expect(shouldAutoApprove({ kind: 'SUPPLIER', phoneVerified: true, settingOn: false })).toBe(false);
  });

  it('default ON: a verified supplier gets an UNVERIFIED account at once, recorded as an automatic approval', async () => {
    const { svc, traderAccounts, prisma, notifications } = setup(base);
    const { phoneProof } = issuePhoneProof('+201012345678');
    const out = await svc.submit(dto({ phoneProof }) as any);
    expect(out).toMatchObject({ ok: true, autoApproved: true });
    expect(traderAccounts.createTrader).toHaveBeenCalledTimes(1);
    const update = prisma.partnerApplication.update.mock.calls[0][0].data;
    expect(update).toMatchObject({ status: 'APPROVED', traderId: 't1', reviewedById: null });
    const adminNotice = notifications.create.mock.calls.find((c: any[]) => c[0].type === 'PARTNER_APPLICATION_SUBMITTED')[0];
    expect(adminNotice.metadata.autoApproved).toBe(true);
  });

  it('setting off, or no phone proof, or a cabin factory: waits for an admin', async () => {
    for (const [setting, extra] of [
      ['0', { phoneProof: issuePhoneProof('+201012345678').phoneProof }],
      [null, {}],
      [null, { kind: 'CABIN_FACTORY', phoneProof: issuePhoneProof('+201012345678').phoneProof }],
    ] as const) {
      const { svc, traderAccounts } = setup(base, { autoSetting: setting });
      const out = await svc.submit(dto(extra) as any);
      expect(out.autoApproved).toBeUndefined();
      expect(traderAccounts.createTrader).not.toHaveBeenCalled();
    }
  });

  it('a failing account creation (number already used) leaves the application in the queue', async () => {
    const { svc, traderAccounts } = setup(base);
    traderAccounts.createTrader.mockRejectedValue(new Error('Another account already uses this number'));
    const out = await svc.submit(dto({ phoneProof: issuePhoneProof('+201012345678').phoneProof }) as any);
    expect(out).toMatchObject({ ok: true });
    expect(out.autoApproved).toBeUndefined();
  });
});
