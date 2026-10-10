import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { createMockPrisma } from '../../test/helpers/prisma.mock';
import { MaintenanceService } from './maintenance.service';
import { MaintenanceAdminService } from './maintenance-admin.service';

const D = (v: number) => new Prisma.Decimal(v);

function build() {
  const prisma = createMockPrisma(['serviceRequest', 'maintenanceSubscription', 'maintenanceInvoice', 'maintenanceVisit']);
  const notifier: any = { toCustomer: jest.fn(), toAdmin: jest.fn(), emailCustomer: jest.fn() };
  return { prisma, notifier, svc: new MaintenanceService(prisma as any, notifier, { resolveReceiptForAttach: jest.fn(async () => ({ asset: { id: 'a1' }, url: 'x' })), markAttached: jest.fn() } as any) };
}

const paidRequest = (over: Record<string, unknown> = {}) => ({
  id: 'r1',
  referenceCode: 'SRV-1',
  type: 'MAINTENANCE_CONTRACT',
  status: 'IN_PROGRESS',
  depositStatus: 'CONFIRMED',
  depositAmount: D(3000),
  customerId: 'u1',
  governorate: 'القاهرة',
  city: 'مدينة نصر',
  street: 'شارع 1',
  landmark: null,
  contactName: 'أحمد',
  contactPhone: '0100',
  maintenanceSubscription: null,
  quote: { id: 'q1', total: D(12000), contractMonths: 12, visitsPerMonth: 2, acceptedAt: new Date() },
  ...over,
});

describe('MaintenanceService.createFromServiceRequest', () => {
  it('ignores a request that is not a maintenance contract', async () => {
    const { svc, prisma } = build();
    prisma.serviceRequest.findUnique.mockResolvedValue(paidRequest({ type: 'REPAIR' }));
    expect(await svc.createFromServiceRequest('r1')).toBeNull();
    expect(prisma.maintenanceSubscription.create).not.toHaveBeenCalled();
  });

  it('waits until the first payment is confirmed', async () => {
    const { svc, prisma } = build();
    prisma.serviceRequest.findUnique.mockResolvedValue(paidRequest({ status: 'ACCEPTED', depositStatus: 'RECEIPT_SUBMITTED' }));
    expect(await svc.createFromServiceRequest('r1')).toBeNull();
  });

  it('refuses a quote without contract months instead of guessing', async () => {
    const { svc, prisma } = build();
    prisma.serviceRequest.findUnique.mockResolvedValue(
      paidRequest({ quote: { id: 'q1', total: D(1000), contractMonths: null, visitsPerMonth: 1, acceptedAt: new Date() } }),
    );
    expect(await svc.createFromServiceRequest('r1')).toBeNull();
  });

  it('is idempotent: an existing subscription is returned untouched', async () => {
    const { svc, prisma } = build();
    const existing = { id: 's1' };
    prisma.serviceRequest.findUnique.mockResolvedValue(paidRequest({ maintenanceSubscription: existing }));
    expect(await svc.createFromServiceRequest('r1')).toBe(existing);
    expect(prisma.maintenanceSubscription.create).not.toHaveBeenCalled();
  });

  it('creates the subscription, month 1 invoice (credited by the deposit) and its visits', async () => {
    const { svc, prisma, notifier } = build();
    prisma.serviceRequest.findUnique.mockResolvedValue(paidRequest());
    prisma.maintenanceSubscription.create.mockImplementation(async ({ data }: any) => ({ id: 's1', nextPeriodIndex: 1, status: 'ACTIVE', ...data }));
    prisma.maintenanceSubscription.updateMany.mockResolvedValue({ count: 1 });
    prisma.maintenanceInvoice.create.mockImplementation(async ({ data }: any) => data);
    prisma.maintenanceVisit.createMany.mockResolvedValue({ count: 2 });

    const now = new Date('2026-03-10T10:00:00Z');
    const sub: any = await svc.createFromServiceRequest('r1', now);

    const data = prisma.maintenanceSubscription.create.mock.calls[0][0].data;
    expect(data.monthlyPrice.toFixed(2)).toBe('1000.00');
    expect(data.upfrontPaid.toFixed(2)).toBe('3000.00');
    expect(data.startDate.toISOString()).toBe('2026-03-10T00:00:00.000Z');
    expect(data.endDate.toISOString()).toBe('2027-03-09T00:00:00.000Z');
    expect(data.visitsPerMonth).toBe(2);

    const inv = prisma.maintenanceInvoice.create.mock.calls[0][0].data;
    expect(inv.periodIndex).toBe(1);
    expect(inv.status).toBe('PAID'); // 3,000 upfront covers month 1
    expect(inv.amountDue.toFixed(2)).toBe('0.00');
    expect(prisma.maintenanceInvoice.create).toHaveBeenCalledTimes(1); // only the period that is due
    expect(prisma.maintenanceVisit.createMany.mock.calls[0][0].data).toHaveLength(2);
    expect(sub.referenceCode).toMatch(/^MNT-/);
    expect(notifier.toCustomer).toHaveBeenCalled();
  });

  it('never throws out of the safe wrapper', async () => {
    const { svc, prisma } = build();
    prisma.serviceRequest.findUnique.mockRejectedValue(new Error('db down'));
    await expect(svc.createFromServiceRequestSafe('r1')).resolves.toBeNull();
  });
});

describe('MaintenanceService customer scoping', () => {
  it('404s on a contract the caller does not own', async () => {
    const { svc, prisma } = build();
    prisma.maintenanceSubscription.findFirst.mockResolvedValue(null);
    await expect(svc.getMine('u2', 's1')).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.maintenanceSubscription.findFirst.mock.calls[0][0].where).toEqual({ id: 's1', customerId: 'u2' });
  });

  it('refuses a receipt for an invoice that is already paid', async () => {
    const { svc, prisma } = build();
    prisma.maintenanceSubscription.findFirst.mockResolvedValue({ id: 's1', invoices: [{ id: 'i1', status: 'PAID' }] });
    await expect(svc.submitInvoiceReceipt('u1', 's1', 'i1', { receiptUrl: 'x' })).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('MaintenanceAdminService lifecycle', () => {
  it('only pauses an active contract', async () => {
    const prisma = createMockPrisma(['maintenanceSubscription']);
    const svc = new MaintenanceAdminService(prisma as any, { toCustomer: jest.fn() } as any, { openIfNeeded: jest.fn() } as any);
    prisma.maintenanceSubscription.updateMany.mockResolvedValue({ count: 0 });
    prisma.maintenanceSubscription.findUnique.mockResolvedValue({ id: 's1', status: 'CANCELLED', invoices: [], visits: [] });
    await expect(svc.pause('s1')).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.maintenanceSubscription.updateMany.mock.calls[0][0].where).toEqual({ id: 's1', status: 'ACTIVE' });
  });
});
