import { activeDelegatedMemberships, MEMBERSHIP_ORDER, ownedBusiness } from './member-sessions';

describe('member-sessions', () => {
  const business = (id: string, over: Record<string, unknown> = {}) => ({
    id,
    companyName: id.toUpperCase(),
    logo: null,
    isActive: true,
    isSupplier: true,
    isCabinManufacturer: false,
    ...over,
  });

  it('asks only for ACTIVE SALES/ACCOUNTS rows in active businesses, most recent first', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    await activeDelegatedMemberships({ businessMember: { findMany } }, 'u1');
    const args = findMany.mock.calls[0][0];
    expect(args.where).toEqual({ userId: 'u1', status: 'ACTIVE', role: { in: ['SALES', 'ACCOUNTS'] }, business: { isActive: true } });
    expect(args.orderBy).toEqual(MEMBERSHIP_ORDER);
  });

  it('drops OWNER rows, missing or deactivated businesses even if the database returned them', async () => {
    const findMany = jest.fn().mockResolvedValue([
      { role: 'OWNER', business: business('a') },
      { role: 'SALES', business: null },
      { role: 'ACCOUNTS', business: business('b', { isActive: false }) },
      { role: 'ACCOUNTS', business: business('c', { isSupplier: false, isCabinManufacturer: true }) },
    ]);
    const list = await activeDelegatedMemberships({ businessMember: { findMany } }, 'u1');
    expect(list).toEqual([
      { id: 'c', companyName: 'C', logo: null, role: 'ACCOUNTS', via: 'MEMBER', capabilities: { supplier: false, cabinManufacturer: true } },
    ]);
  });

  it('describes an owned business as OWNER', () => {
    expect(ownedBusiness(business('tp'))).toEqual({
      id: 'tp',
      companyName: 'TP',
      logo: null,
      role: 'OWNER',
      via: 'OWNER',
      capabilities: { supplier: true, cabinManufacturer: false },
    });
  });
});
