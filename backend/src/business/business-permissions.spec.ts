import {
  ASSIGNABLE_ROLES,
  BUSINESS_ACTIONS,
  BUSINESS_PERMISSIONS,
  BusinessRole,
  can,
  capabilitiesOf,
} from './business-permissions';

const ROLES: BusinessRole[] = ['OWNER', 'SALES', 'ACCOUNTS'];

/** The matrix written out by hand, so a change to the table must change this test on purpose. */
const EXPECTED: Record<string, Record<BusinessRole, boolean>> = {
  'team.read': { OWNER: true, SALES: true, ACCOUNTS: true },
  'team.manage': { OWNER: true, SALES: false, ACCOUNTS: false },
  'inbox.read': { OWNER: true, SALES: true, ACCOUNTS: true },
  'requests.respond': { OWNER: true, SALES: true, ACCOUNTS: false },
  'catalog.write': { OWNER: true, SALES: true, ACCOUNTS: false },
  'money.read': { OWNER: true, SALES: false, ACCOUNTS: true },
  'money.confirm': { OWNER: true, SALES: false, ACCOUNTS: true },
  'money.write': { OWNER: true, SALES: false, ACCOUNTS: false },
  'profile.write': { OWNER: true, SALES: false, ACCOUNTS: false },
};

describe('business permission matrix', () => {
  it('covers every declared action (no action is left unclassified)', () => {
    expect(Object.keys(EXPECTED).sort()).toEqual([...BUSINESS_ACTIONS].sort());
    expect(Object.keys(BUSINESS_PERMISSIONS).sort()).toEqual([...BUSINESS_ACTIONS].sort());
  });

  describe.each(BUSINESS_ACTIONS)('%s', (action) => {
    it.each(ROLES)('%s', (role) => {
      expect(can(role, action)).toBe(EXPECTED[action][role]);
    });
  });

  it('owner-only: team management, money writes (dues, bank details, payouts), profile', () => {
    for (const action of ['team.manage', 'money.write', 'profile.write']) {
      expect(can('OWNER', action)).toBe(true);
      expect(can('SALES', action)).toBe(false);
      expect(can('ACCOUNTS', action)).toBe(false);
    }
  });

  it('ACCOUNTS sees money but cannot change catalog or answer requests', () => {
    expect(can('ACCOUNTS', 'money.read')).toBe(true);
    expect(can('ACCOUNTS', 'catalog.write')).toBe(false);
    expect(can('ACCOUNTS', 'requests.respond')).toBe(false);
  });

  it('SALES handles requests and catalog but never touches money', () => {
    expect(can('SALES', 'requests.respond')).toBe(true);
    expect(can('SALES', 'catalog.write')).toBe(true);
    expect(can('SALES', 'money.read')).toBe(false);
    expect(can('SALES', 'money.write')).toBe(false);
  });

  describe('default-deny', () => {
    it.each([undefined, null, '', 'ADMIN', 'CUSTOMER', 'TRADER', 'owner', 'FINANCE'])('unknown role %p can do nothing', (role) => {
      for (const action of BUSINESS_ACTIONS) expect(can(role as any, action)).toBe(false);
    });

    it.each([undefined, null, '', 'money.writ', 'team.*', 'toString', '__proto__', 'constructor'])('unknown action %p is denied to everyone, owner included', (action) => {
      for (const role of ROLES) expect(can(role, action as any)).toBe(false);
    });
  });

  it('OWNER is never assignable', () => {
    expect([...ASSIGNABLE_ROLES]).toEqual(['SALES', 'ACCOUNTS']);
  });

  it('capabilities: both flags may be on; absent means off', () => {
    expect(capabilitiesOf({ isSupplier: true, isCabinManufacturer: true })).toEqual({ supplier: true, cabinManufacturer: true });
    expect(capabilitiesOf({ isSupplier: false, isCabinManufacturer: true })).toEqual({ supplier: false, cabinManufacturer: true });
    expect(capabilitiesOf({})).toEqual({ supplier: false, cabinManufacturer: false });
  });
});
