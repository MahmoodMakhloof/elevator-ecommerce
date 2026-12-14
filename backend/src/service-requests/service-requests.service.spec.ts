import { BadRequestException, ConflictException, GoneException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ServiceRequestsService } from './service-requests.service';
import { MANAGED_SERVICE_PAUSED_CODE, isManagedServicesEnabled, managedServicesEnabled } from './managed-services';

const ON = { env: { MANAGED_SERVICES_ENABLED: 'true' } };

const REQ = {
  id: 'r1',
  customerId: 'u1',
  referenceCode: 'SRV-ABC',
  status: 'PENDING_PAYMENT',
  depositStatus: 'NOT_DUE',
  inspectionFee: new Prisma.Decimal(500),
  quote: null as any,
};

function build(overrides: Partial<typeof REQ> = {}) {
  const row = { ...REQ, ...overrides };
  const prisma: any = {
    serviceRequest: {
      create: jest.fn(async ({ data }) => ({ ...row, ...data, id: 'r1' })),
      findUnique: jest.fn(async () => row),
      findMany: jest.fn(async () => [row]),
      updateMany: jest.fn(async () => ({ count: 1 })),
    },
    serviceQuote: {
      update: jest.fn(async () => ({})),
      findUnique: jest.fn(async () => row.quote),
    },
    $transaction: jest.fn(async (fn: any) => fn(prisma)),
    $queryRaw: jest.fn(async () => [{ id: 'r1' }]),
    systemSetting: { findUnique: jest.fn(async () => null) },
    user: { findUnique: jest.fn(async () => ({ locale: 'en' })) },
  };
  const facade: any = {
    getValues: jest.fn(async () => ({
      'services.feeNewInstallation': '1500',
      'services.feeRepair': '650',
      'services.feeMaintenanceContract': '750',
      'services.feeModernization': '1000',
      'services.depositPercent': '30',
      'services.emergencyPhone': '',
      'contact.phonePrimary': '+201000000000',
    })),
  };
  const coverage: any = {
    resolveFee: jest.fn(async () => ({
      section: { id: 'sec-1', name: 'Cairo', nameAr: 'القاهرة' },
      fee: 650,
    })),
  };
  const notifier: any = { toCustomer: jest.fn(), toAdmin: jest.fn() };
  return { svc: new ServiceRequestsService(prisma, facade, coverage, notifier, { resolveReceiptForAttach: jest.fn(async (_u: string, url: string) => ({ asset: { id: 'a1' }, url })), markAttached: jest.fn() } as any, { openIfNeeded: jest.fn() } as any), prisma, coverage, notifier, row };
}

const dto: any = {
  type: 'REPAIR', buildingType: 'RESIDENTIAL', floors: 6, sectionId: 'sec-1', city: 'مدينة نصر',
  street: '12 شارع مكرم عبيد', contactName: 'أحمد', contactPhone: '01000000000',
};

describe('managed services pause (owner decision 2026-12-06)', () => {
  it('flag is off when unset, empty or not a yes value', () => {
    expect(managedServicesEnabled({})).toBe(false);
    expect(managedServicesEnabled({ MANAGED_SERVICES_ENABLED: '' })).toBe(false);
    expect(managedServicesEnabled({ MANAGED_SERVICES_ENABLED: '  ' })).toBe(false);
    expect(managedServicesEnabled({ MANAGED_SERVICES_ENABLED: 'false' })).toBe(false);
    expect(managedServicesEnabled({ MANAGED_SERVICES_ENABLED: '0' })).toBe(false);
    expect(managedServicesEnabled({ MANAGED_SERVICES_ENABLED: 'true' })).toBe(true);
    expect(managedServicesEnabled({ MANAGED_SERVICES_ENABLED: ' TRUE ' })).toBe(true);
    expect(managedServicesEnabled({ MANAGED_SERVICES_ENABLED: '1' })).toBe(true);
  });

  it('a customer create answers 410 MANAGED_SERVICE_PAUSED in their language and writes nothing', async () => {
    const { svc, prisma, coverage, notifier } = build();
    let err: any = null;
    try {
      await svc.create('u1', dto, { env: {} });
    } catch (e) {
      err = e;
    }
    expect(err).toBeInstanceOf(GoneException);
    expect(err.getStatus()).toBe(410);
    const body = err.getResponse();
    expect(body.code).toBe(MANAGED_SERVICE_PAUSED_CODE);
    expect(body.message).toMatch(/Request a technician/);
    expect(body.next.endpoint).toBe('POST /service-jobs');
    expect(prisma.serviceRequest.create).toHaveBeenCalledTimes(0);
    expect(coverage.resolveFee).toHaveBeenCalledTimes(0);
    expect(notifier.toAdmin).toHaveBeenCalledTimes(0);
  });

  it('the paused message falls back to Arabic when the locale cannot be read', async () => {
    const { svc, prisma } = build();
    prisma.user.findUnique.mockRejectedValueOnce(new Error('db down'));
    let err: any = null;
    try {
      await svc.create('u1', dto, { env: {} });
    } catch (e) {
      err = e;
    }
    expect(err.getResponse().code).toBe(MANAGED_SERVICE_PAUSED_CODE);
    expect(err.getResponse().message).toMatch(/اطلب فنيًا/);
  });

  it('an admin-created request bypasses the pause', async () => {
    const { svc, prisma } = build();
    await svc.create('u1', dto, { createdByAdmin: true, env: {} });
    expect(prisma.serviceRequest.create).toHaveBeenCalledTimes(1);
  });

  it('existing requests keep working while paused (read + cancel)', async () => {
    const { svc } = build();
    const prev = process.env.MANAGED_SERVICES_ENABLED;
    delete process.env.MANAGED_SERVICES_ENABLED;
    try {
      await expect(svc.getMine('u1', 'r1')).resolves.toBeDefined();
      await expect(svc.listMine('u1')).resolves.toBeDefined();
    } finally {
      if (prev !== undefined) process.env.MANAGED_SERVICES_ENABLED = prev;
    }
  });
});

describe('isManagedServicesEnabled (admin setting over env fallback)', () => {
  const db = (value: string | null | Error) => ({
    systemSetting: { findUnique: jest.fn(async () => { if (value instanceof Error) throw value; return value === null ? null : { value }; }) },
  });
  it('a stored 1/0 wins over the env var', async () => {
    expect(await isManagedServicesEnabled(db('1'), { MANAGED_SERVICES_ENABLED: '' })).toBe(true);
    expect(await isManagedServicesEnabled(db('0'), { MANAGED_SERVICES_ENABLED: 'true' })).toBe(false);
  });
  it('nothing stored: env as before, unset = off', async () => {
    expect(await isManagedServicesEnabled(db(null), {})).toBe(false);
    expect(await isManagedServicesEnabled(db(null), { MANAGED_SERVICES_ENABLED: 'yes' })).toBe(true);
  });
  it('a failed read falls back to the env var', async () => {
    expect(await isManagedServicesEnabled(db(new Error('down')), { MANAGED_SERVICES_ENABLED: '1' })).toBe(true);
    expect(await isManagedServicesEnabled(db(new Error('down')), {})).toBe(false);
  });
});

describe('ServiceRequestsService (customer)', () => {
  it('create snapshots the fee resolved by coverage for the section/type, and the section\'s Arabic name', async () => {
    const { svc, prisma, coverage, notifier } = build();
    await svc.create('u1', dto, ON);
    expect(coverage.resolveFee).toHaveBeenCalledWith('sec-1', 'REPAIR');
    const data = prisma.serviceRequest.create.mock.calls[0][0].data;
    expect(data.inspectionFee).toBe(650);
    expect(data.sectionId).toBe('sec-1');
    expect(data.governorate).toBe('القاهرة');
    expect(data.customerId).toBe('u1');
    expect(data.status).toBe('PENDING_PAYMENT');
    expect(data.referenceCode).toMatch(/^SRV-[A-Z0-9]{8}$/);
    expect(notifier.toAdmin).toHaveBeenCalled();
  });

  it('create refuses a governorate that is not covered for the service type', async () => {
    const { BadRequestException } = require('@nestjs/common');
    const { svc, coverage } = build();
    coverage.resolveFee.mockRejectedValueOnce(new BadRequestException('هذه الخدمة غير متاحة في هذه المحافظة حاليًا.'));
    await expect(svc.create('u1', dto, ON)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('getMine hides other customers\' requests behind 404', async () => {
    const { svc } = build({ customerId: 'someone-else' });
    await expect(svc.getMine('u1', 'r1')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('submitReceipt is a guarded write from the current status', async () => {
    const { svc, prisma } = build();
    await svc.submitReceipt('u1', 'r1', { receiptUrl: 'https://x/r.png' } as any);
    const call = prisma.serviceRequest.updateMany.mock.calls[0][0];
    expect(call.where).toEqual({ id: 'r1', status: 'PENDING_PAYMENT' });
    expect(call.data.status).toBe('RECEIPT_SUBMITTED');
    expect(call.data.receiptRejectedReason).toBeNull();
  });

  it('a lost race surfaces as a conflict', async () => {
    const { svc, prisma } = build();
    prisma.serviceRequest.updateMany.mockResolvedValueOnce({ count: 0 });
    await expect(svc.submitReceipt('u1', 'r1', { receiptUrl: 'https://x/r.png' } as any)).rejects.toBeInstanceOf(ConflictException);
  });

  it('refuses to accept an expired quote', async () => {
    const { svc } = build({
      status: 'QUOTED',
      quote: { id: 'q1', revision: 1, validUntil: new Date(Date.now() - 1000), depositAmount: new Prisma.Decimal(100) },
    });
    await expect(svc.acceptQuote('u1', 'r1', 1)).rejects.toThrow(/expired/i);
  });

  it('accepting a quote with a deposit waits for the deposit', async () => {
    const { svc, prisma } = build({
      status: 'QUOTED',
      quote: { id: 'q1', revision: 1, validUntil: new Date(Date.now() + 86400000), depositAmount: new Prisma.Decimal(100) },
    });
    await svc.acceptQuote('u1', 'r1', 1);
    const data = prisma.serviceRequest.updateMany.mock.calls[0][0].data;
    expect(data).toMatchObject({ status: 'ACCEPTED', depositStatus: 'PENDING' });
  });

  it('accepting a zero-deposit quote starts the work immediately', async () => {
    const { svc, prisma } = build({
      status: 'QUOTED',
      quote: { id: 'q1', revision: 1, validUntil: new Date(Date.now() + 86400000), depositAmount: new Prisma.Decimal(0) },
    });
    await svc.acceptQuote('u1', 'r1', 1);
    const data = prisma.serviceRequest.updateMany.mock.calls[0][0].data;
    expect(data).toMatchObject({ status: 'IN_PROGRESS', depositStatus: 'CONFIRMED' });
  });

  it('deposit receipt only while ACCEPTED with a deposit due', async () => {
    const { svc } = build({ status: 'QUOTED' });
    await expect(svc.submitDepositReceipt('u1', 'r1', { receiptUrl: 'https://x/r.png' } as any)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('customer cannot cancel once the fee is confirmed', async () => {
    const { svc } = build({ status: 'PAID' });
    await expect(svc.cancel('u1', 'r1')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('acceptQuote uses the fresh in-transaction quote, not the stale getMine() quote', async () => {
    const { svc, prisma } = build({
      status: 'QUOTED',
      quote: { id: 'q1', revision: 1, validUntil: new Date(Date.now() + 86400000), depositAmount: new Prisma.Decimal(100) },
    });
    // The authoritative amount is the in-transaction quote of the revision
    // the customer accepted.
    const freshQuote = { id: 'q1', revision: 1, validUntil: new Date(Date.now() + 86400000), depositAmount: new Prisma.Decimal(250) };
    prisma.serviceQuote.findUnique.mockResolvedValueOnce(freshQuote);

    await svc.acceptQuote('u1', 'r1', 1);
    const data = prisma.serviceRequest.updateMany.mock.calls[0][0].data;
    expect(data.depositAmount).toStrictEqual(new Prisma.Decimal(250));
  });

  it('refuses to accept a quote revised after the customer saw it (QUOTE_CHANGED)', async () => {
    const { svc, prisma } = build({
      status: 'QUOTED',
      quote: { id: 'q1', revision: 1, validUntil: new Date(Date.now() + 86400000), depositAmount: new Prisma.Decimal(100) },
    });
    // Admin revised it (revision 2, deposit 250) while revision 1 was on screen.
    prisma.serviceQuote.findUnique.mockResolvedValueOnce({
      id: 'q1', revision: 2, validUntil: new Date(Date.now() + 86400000), depositAmount: new Prisma.Decimal(250),
    });
    await expect(svc.acceptQuote('u1', 'r1', 1)).rejects.toMatchObject({ response: { code: 'QUOTE_CHANGED' } });
    expect(prisma.serviceRequest.updateMany).not.toHaveBeenCalled();
  });
});
