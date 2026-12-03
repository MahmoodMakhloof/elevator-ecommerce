import { PartnerApplicationsService } from './partner-applications.service';
import { approvedNotice, rejectedNotice } from './partner-application.notices';

const base = {
  id: 'pa1', reference: 'PA-ABC234', kind: 'SUPPLIER', companyName: 'Acme', contactName: 'Ali',
  phone: '+201012345678', email: 'ali@example.com', countryCode: 'EG', governorate: 'Cairo', city: null,
  commercialRecord: null, specialties: null, categoryIds: null, servedCountries: null,
  status: 'NEW', adminNotes: null, traderId: null,
};

function setup(app: any, updated: any) {
  const prisma: any = {
    partnerApplication: {
      findUnique: jest.fn().mockResolvedValue(app),
      update: jest.fn().mockResolvedValue(updated),
    },
    user: { findMany: jest.fn().mockResolvedValue([]) },
  };
  const notifications = { create: jest.fn().mockResolvedValue({}) };
  const traderAccounts = {
    createTrader: jest.fn().mockResolvedValue({ traderProfile: { id: 't1' }, user: { loginPhone: '+201012345678' }, warnings: [] }),
  };
  const mail = { send: jest.fn().mockResolvedValue({ sent: true }) };
  const svc = new PartnerApplicationsService(prisma, notifications as any, traderAccounts as any, {} as any, mail as any);
  return { svc, prisma, notifications, traderAccounts, mail };
}

describe('PartnerApplicationsService applicant notices', () => {
  it('approve: in-app notice to the new trader account and an email, once', async () => {
    const { svc, notifications, mail } = setup(base, { ...base, status: 'APPROVED', traderId: 't1' });
    await svc.approve('pa1', {} as any, 'admin1');
    expect(notifications.create).toHaveBeenCalledTimes(1);
    expect(notifications.create).toHaveBeenCalledWith(
      expect.objectContaining({ traderId: 't1', type: 'SYSTEM_ALERT', title: approvedNotice({ reference: 'PA-ABC234' }).title }),
    );
    expect(mail.send).toHaveBeenCalledTimes(1);
    expect(mail.send).toHaveBeenCalledWith(expect.objectContaining({ to: 'ali@example.com' }));
  });

  it('re-approving an approved application throws and notifies nobody', async () => {
    const { svc, notifications, mail, traderAccounts } = setup({ ...base, status: 'APPROVED', traderId: 't1' }, base);
    await expect(svc.approve('pa1', {} as any, 'admin1')).rejects.toThrow('already approved');
    expect(traderAccounts.createTrader).not.toHaveBeenCalled();
    expect(notifications.create).not.toHaveBeenCalled();
    expect(mail.send).not.toHaveBeenCalled();
  });

  it('approve without an email still notifies in-app and never sends mail', async () => {
    const { svc, notifications, mail } = setup({ ...base, email: null }, { ...base, email: null, status: 'APPROVED', traderId: 't1' });
    await svc.approve('pa1', {} as any, 'admin1');
    expect(notifications.create).toHaveBeenCalledTimes(1);
    expect(mail.send).not.toHaveBeenCalled();
  });

  it('a failing channel never fails the approval', async () => {
    const { svc, notifications, mail } = setup(base, { ...base, status: 'APPROVED', traderId: 't1' });
    notifications.create.mockRejectedValue(new Error('db'));
    mail.send.mockRejectedValue(new Error('smtp'));
    await expect(svc.approve('pa1', {} as any, 'admin1')).resolves.toBeTruthy();
  });

  it('reject (status -> REJECTED) emails the applicant with the reason', async () => {
    const notes = 'سبب الرفض: السجل التجاري غير واضح';
    const { svc, mail } = setup(base, { ...base, status: 'REJECTED', adminNotes: notes });
    await svc.update('pa1', { status: 'REJECTED', adminNotes: notes } as any, 'admin1');
    expect(mail.send).toHaveBeenCalledTimes(1);
    const sent = mail.send.mock.calls[0][0];
    expect(sent.to).toBe('ali@example.com');
    expect(sent.text).toBe(rejectedNotice({ reference: 'PA-ABC234', reason: 'السجل التجاري غير واضح' }).body);
  });

  it('saving notes on an already-rejected application does not notify again', async () => {
    const { svc, mail, notifications } = setup({ ...base, status: 'REJECTED' }, { ...base, status: 'REJECTED', adminNotes: 'x' });
    await svc.update('pa1', { status: 'REJECTED', adminNotes: 'x' } as any, 'admin1');
    expect(mail.send).not.toHaveBeenCalled();
    expect(notifications.create).not.toHaveBeenCalled();
  });

  it('non-rejection status changes (CONTACTED) send nothing', async () => {
    const { svc, mail } = setup(base, { ...base, status: 'CONTACTED' });
    await svc.update('pa1', { status: 'CONTACTED' } as any, 'admin1');
    expect(mail.send).not.toHaveBeenCalled();
  });
});
