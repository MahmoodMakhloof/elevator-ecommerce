import { BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { NEEDS_ACTION_WHERE, ServiceRequestsAdminService } from './service-requests-admin.service';

function build(row: any) {
  const prisma: any = {
    serviceRequest: {
      findUnique: jest.fn(async () => row),
      findMany: jest.fn(async () => [row]),
      count: jest.fn(async () => 1),
      updateMany: jest.fn(async () => ({ count: 1 })),
    },
    serviceQuote: { upsert: jest.fn(async () => ({})) },
    $transaction: jest.fn(async (fn: any) => fn(prisma)),
    $queryRaw: jest.fn(),
  };
  const facade: any = { getValues: jest.fn(async () => ({ 'services.depositPercent': '30' })) };
  const notifier: any = { toCustomer: jest.fn(), toAdmin: jest.fn() };
  return { svc: new ServiceRequestsAdminService(prisma, facade, notifier, { openIfNeeded: jest.fn() } as any), prisma, notifier };
}

const base = { id: 'r1', customerId: 'u1', referenceCode: 'SRV-1', inspectionFee: new Prisma.Decimal(1500), quote: null };

describe('ServiceRequestsAdminService', () => {
  it('confirmPayment requires a receipt on file', async () => {
    const { svc } = build({ ...base, status: 'RECEIPT_SUBMITTED', receiptUrl: null });
    await expect(svc.confirmPayment('r1', 'a1')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('confirmPayment moves RECEIPT_SUBMITTED → PAID and tells the customer', async () => {
    const { svc, prisma, notifier } = build({ ...base, status: 'RECEIPT_SUBMITTED', receiptUrl: 'https://x/r.png' });
    await svc.confirmPayment('r1', 'a1');
    const call = prisma.serviceRequest.updateMany.mock.calls[0][0];
    expect(call.where).toEqual({ id: 'r1', status: 'RECEIPT_SUBMITTED' });
    expect(call.data).toMatchObject({ status: 'PAID', paidConfirmedById: 'a1' });
    expect(notifier.toCustomer).toHaveBeenCalled();
  });

  it('rejectReceipt sends the request back to PENDING_PAYMENT with the reason', async () => {
    const { svc, prisma } = build({ ...base, status: 'RECEIPT_SUBMITTED' });
    await svc.rejectReceipt('r1', 'المبلغ ناقص');
    expect(prisma.serviceRequest.updateMany.mock.calls[0][0].data).toMatchObject({
      status: 'PENDING_PAYMENT',
      receiptRejectedReason: 'المبلغ ناقص',
    });
  });

  it('upsertQuote stores computed money with the inspection credit', async () => {
    const { svc, prisma } = build({ ...base, status: 'INSPECTED' });
    await svc.upsertQuote('r1', {
      lines: [{ description: 'تركيب', quantity: 1, unitPrice: 100000 }],
      validUntil: new Date(Date.now() + 7 * 86400000).toISOString(),
    } as any);
    const { create } = prisma.serviceQuote.upsert.mock.calls[0][0];
    expect(create.subtotal.toFixed(2)).toBe('100000.00');
    expect(create.inspectionCredit.toFixed(2)).toBe('1500.00');
    expect(create.total.toFixed(2)).toBe('98500.00');
    expect(create.depositAmount.toFixed(2)).toBe('29550.00');
    expect(prisma.serviceRequest.updateMany.mock.calls[0][0].data.status).toBe('QUOTED');
  });

  it('upsertQuote refuses a validity date in the past', async () => {
    const { svc } = build({ ...base, status: 'INSPECTED' });
    await expect(
      svc.upsertQuote('r1', { lines: [{ description: 'x', quantity: 1, unitPrice: 1 }], validUntil: '2020-01-01T00:00:00Z' } as any),
    ).rejects.toThrow(/future/i);
  });

  it('revising a quote clears a previous accept/decline', async () => {
    const { svc, prisma } = build({ ...base, status: 'QUOTED', quote: { id: 'q1' } });
    await svc.upsertQuote('r1', {
      lines: [{ description: 'x', quantity: 1, unitPrice: 5000 }],
      validUntil: new Date(Date.now() + 86400000).toISOString(),
    } as any);
    expect(prisma.serviceQuote.upsert.mock.calls[0][0].update).toMatchObject({ acceptedAt: null, declinedAt: null, declineReason: null });
  });

  it('confirmDeposit only when a deposit receipt is waiting', async () => {
    const { svc } = build({ ...base, status: 'ACCEPTED', depositStatus: 'PENDING' });
    await expect(svc.confirmDeposit('r1', 'a1')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('confirmDeposit starts the work', async () => {
    const { svc, prisma } = build({ ...base, status: 'ACCEPTED', depositStatus: 'RECEIPT_SUBMITTED' });
    await svc.confirmDeposit('r1', 'a1');
    const call = prisma.serviceRequest.updateMany.mock.calls[0][0];
    expect(call.where).toEqual({ id: 'r1', status: 'ACCEPTED', depositStatus: 'RECEIPT_SUBMITTED' });
    expect(call.data).toMatchObject({ status: 'IN_PROGRESS', depositStatus: 'CONFIRMED', depositConfirmedById: 'a1' });
  });

  it('cannot cancel a job that is already in progress', async () => {
    const { svc } = build({ ...base, status: 'IN_PROGRESS' });
    await expect(svc.cancel('r1', 'سبب', 'a1')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('list applies the same needs-action condition the sidebar badge counts, AND-ed with the other filters', async () => {
    const { svc, prisma } = build({ ...base, status: 'ACCEPTED' });
    await svc.list({ needsAction: true, type: 'REPAIR' } as any);
    expect(prisma.serviceRequest.findMany.mock.calls[0][0].where).toEqual({
      AND: [{ type: 'REPAIR' }, NEEDS_ACTION_WHERE],
    });
  });

  it('list without needsAction does not add the needs-action condition', async () => {
    const { svc, prisma } = build({ ...base, status: 'PAID' });
    await svc.list({ status: 'PAID' } as any);
    expect(prisma.serviceRequest.findMany.mock.calls[0][0].where).toEqual({ AND: [{ status: 'PAID' }] });
  });

  it('actionCount uses the same NEEDS_ACTION_WHERE condition', async () => {
    const { svc, prisma } = build({ ...base, status: 'RECEIPT_SUBMITTED' });
    await svc.actionCount();
    expect(prisma.serviceRequest.count.mock.calls[0][0]).toEqual({ where: NEEDS_ACTION_WHERE });
  });
});
