import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { BUSINESS_ACTION_KEY, BusinessGuard } from './business.guard';

function ctx(req: any, action?: string): ExecutionContext {
  const handler = () => undefined;
  if (action) Reflect.defineMetadata(BUSINESS_ACTION_KEY, action, handler);
  return {
    getHandler: () => handler,
    getClass: () => class {},
    switchToHttp: () => ({ getRequest: () => req }),
  } as any;
}

const profile = (over: any = {}) => ({ id: 'biz-1', isActive: true, isSupplier: true, isCabinManufacturer: false, ...over });

function guardWith(findFirst: jest.Mock) {
  return new BusinessGuard(new Reflector(), { businessMember: { findFirst } } as any);
}

describe('BusinessGuard', () => {
  it('lets the account user act as OWNER even without a members row', async () => {
    const findFirst = jest.fn().mockResolvedValue(null);
    const req: any = { user: { id: 'u1', role: 'TRADER', isActive: true, traderProfile: profile() }, headers: {} };
    await expect(guardWith(findFirst).canActivate(ctx(req, 'money.write'))).resolves.toBe(true);
    expect(req.business).toMatchObject({ businessId: 'biz-1', role: 'OWNER', via: 'OWNER' });
  });

  it('a member acts with their delegated role: SALES may respond, may not pay', async () => {
    const findFirst = jest.fn().mockResolvedValue({
      id: 'm1',
      businessId: 'biz-1',
      role: 'SALES',
      business: { id: 'biz-1', isActive: true, isSupplier: true, isCabinManufacturer: true },
    });
    const g = guardWith(findFirst);
    const mk = () => ({ user: { id: 'u2', role: 'CUSTOMER', isActive: true, traderProfile: null }, headers: {} });
    await expect(g.canActivate(ctx(mk(), 'requests.respond'))).resolves.toBe(true);
    await expect(g.canActivate(ctx(mk(), 'money.write'))).rejects.toBeInstanceOf(ForbiddenException);
    await expect(g.canActivate(ctx(mk(), 'team.manage'))).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('ACCOUNTS reads money, cannot answer requests', async () => {
    const findFirst = jest.fn().mockResolvedValue({
      id: 'm1',
      businessId: 'biz-1',
      role: 'ACCOUNTS',
      business: { id: 'biz-1', isActive: true, isSupplier: true, isCabinManufacturer: false },
    });
    const g = guardWith(findFirst);
    const mk = () => ({ user: { id: 'u2', role: 'CUSTOMER', isActive: true }, headers: {} });
    await expect(g.canActivate(ctx(mk(), 'money.read'))).resolves.toBe(true);
    await expect(g.canActivate(ctx(mk(), 'requests.respond'))).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('default-deny: no action metadata, unknown action, no user, inactive user', async () => {
    const findFirst = jest.fn().mockResolvedValue(null);
    const g = guardWith(findFirst);
    const owner = () => ({ user: { id: 'u1', role: 'TRADER', isActive: true, traderProfile: profile() }, headers: {} });
    await expect(g.canActivate(ctx(owner()))).rejects.toBeInstanceOf(ForbiddenException);
    await expect(g.canActivate(ctx(owner(), 'money.writ'))).rejects.toBeInstanceOf(ForbiddenException);
    await expect(g.canActivate(ctx({ headers: {} }, 'inbox.read'))).rejects.toBeInstanceOf(ForbiddenException);
    await expect(g.canActivate(ctx({ user: { ...owner().user, isActive: false }, headers: {} }, 'inbox.read'))).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('a user with no profile and no active membership is denied', async () => {
    const findFirst = jest.fn().mockResolvedValue(null);
    const req = { user: { id: 'u3', role: 'CUSTOMER', isActive: true }, headers: {} };
    await expect(guardWith(findFirst).canActivate(ctx(req, 'inbox.read'))).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('a deactivated business locks out the owner and the members', async () => {
    const owner = { user: { id: 'u1', role: 'TRADER', isActive: true, traderProfile: profile({ isActive: false }) }, headers: {} };
    await expect(guardWith(jest.fn()).canActivate(ctx(owner, 'inbox.read'))).rejects.toBeInstanceOf(ForbiddenException);

    const findFirst = jest.fn().mockResolvedValue({ id: 'm', businessId: 'biz-1', role: 'SALES', business: { id: 'biz-1', isActive: false } });
    const member = { user: { id: 'u2', role: 'CUSTOMER', isActive: true }, headers: {} };
    await expect(guardWith(findFirst).canActivate(ctx(member, 'inbox.read'))).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('only ACTIVE SALES/ACCOUNTS rows can authorise a member: the query excludes OWNER, INVITED, REMOVED', async () => {
    const findFirst = jest.fn().mockResolvedValue(null);
    const req = { user: { id: 'u2', role: 'CUSTOMER', isActive: true }, headers: { 'x-business-id': 'biz-9' } };
    await expect(guardWith(findFirst).canActivate(ctx(req, 'inbox.read'))).rejects.toBeInstanceOf(ForbiddenException);
    const where = findFirst.mock.calls[0][0].where;
    expect(where).toMatchObject({ userId: 'u2', status: 'ACTIVE', businessId: 'biz-9', role: { in: ['SALES', 'ACCOUNTS'] } });
  });

  it('an owner naming ANOTHER business is treated as a member there, never as its owner', async () => {
    const findFirst = jest.fn().mockResolvedValue(null);
    const req = { user: { id: 'u1', role: 'TRADER', isActive: true, traderProfile: profile() }, headers: { 'x-business-id': 'biz-other' } };
    await expect(guardWith(findFirst).canActivate(ctx(req, 'money.write'))).rejects.toBeInstanceOf(ForbiddenException);
    expect(findFirst.mock.calls[0][0].where.businessId).toBe('biz-other');
  });

  it('an admin never acts as a business member', async () => {
    const findFirst = jest.fn();
    const req = { user: { id: 'a1', role: 'ADMIN', isActive: true }, headers: {} };
    await expect(guardWith(findFirst).canActivate(ctx(req, 'inbox.read'))).rejects.toBeInstanceOf(ForbiddenException);
    expect(findFirst).not.toHaveBeenCalled();
  });
});
