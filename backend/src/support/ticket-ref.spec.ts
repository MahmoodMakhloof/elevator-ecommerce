import { assertTicketRef, ownershipWhere } from './ticket-ref';

describe('support ticket ref', () => {
  const finder = (row: unknown) => ({ findFirst: jest.fn().mockResolvedValue(row) });
  const prisma = (row: unknown) => ({ order: finder(row), partRequest: finder(row), serviceJob: finder(row), tender: finder(row), cabinOrder: finder(row) });

  it('accepts the user’s own record and returns the ref', async () => {
    const p = prisma({ id: 'o1' });
    await expect(assertTicketRef(p, { type: 'ORDER', id: 'o1' }, 'u1')).resolves.toEqual({ type: 'ORDER', id: 'o1' });
    expect(p.order.findFirst).toHaveBeenCalledWith({ where: { id: 'o1', userId: 'u1' }, select: { id: true } });
  });

  it('refuses someone else’s record or an unknown type (400 SUPPORT_REF_INVALID, MSA message)', async () => {
    await expect(assertTicketRef(prisma(null), { type: 'CABIN_ORDER', id: 'c1' }, 'u1')).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'SUPPORT_REF_INVALID', message: 'العنصر المرتبط بالتذكرة غير موجود أو لا يخص حسابك.' }),
    });
    await expect(assertTicketRef(prisma({ id: 'x' }), { type: 'INVOICE' as any, id: 'x' }, 'u1')).rejects.toMatchObject({ response: expect.objectContaining({ code: 'SUPPORT_REF_INVALID' }) });
  });

  it('no ref is fine; tenders also match a bidder', async () => {
    await expect(assertTicketRef(prisma(null), undefined, 'u1')).resolves.toBeNull();
    expect(ownershipWhere({ type: 'TENDER', id: 't1' }, 'u1').where).toEqual({ id: 't1', OR: [{ customerId: 'u1' }, { participants: { some: { userId: 'u1' } } }] });
    expect(ownershipWhere({ type: 'JOB', id: 'j1' }, 'u1').model).toBe('serviceJob');
  });
});
