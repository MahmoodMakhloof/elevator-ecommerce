import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { UsersService } from './users.service';
import { createMockPrisma } from '../../test/helpers/prisma.mock';

describe('UsersService', () => {
  let prisma: ReturnType<typeof createMockPrisma>;
  let activityLogs: { logUserStatusChanged: jest.Mock; logUserUpdated: jest.Mock };
  let service: UsersService;

  const dbUser = {
    id: 'u1',
    name: 'User One',
    email: 'u1@test.local',
    role: 'CUSTOMER',
    isActive: true,
  };

  beforeEach(() => {
    prisma = createMockPrisma(['user']);
    activityLogs = {
      logUserStatusChanged: jest.fn().mockResolvedValue(undefined),
      logUserUpdated: jest.fn().mockResolvedValue(undefined),
    };
    service = new UsersService(prisma as any, activityLogs as any);
  });

  describe('findOne', () => {
    it('throws NotFoundException when user does not exist', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      await expect(service.findOne('ghost')).rejects.toBeInstanceOf(NotFoundException);
    });

    it('returns the user when found', async () => {
      prisma.user.findUnique.mockResolvedValue(dbUser);
      await expect(service.findOne('u1')).resolves.toEqual(dbUser);
    });
  });

  describe('update', () => {
    it('throws NotFoundException when user does not exist', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      await expect(
        service.update('ghost', { isActive: false }, 'admin1'),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it('deactivation updates isActive and logs the status change', async () => {
      prisma.user.findUnique.mockResolvedValue(dbUser);
      prisma.user.update.mockResolvedValue({ ...dbUser, isActive: false });

      const result = await service.update('u1', { isActive: false }, 'admin1');

      expect(prisma.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'u1' },
          data: { isActive: false, tokenVersion: { increment: 1 } },
        }),
      );
      expect(activityLogs.logUserStatusChanged).toHaveBeenCalledWith(
        'u1',
        'admin1',
        'User One',
        true,
        false,
      );
      expect(result.isActive).toBe(false);
    });

    it('no-op when isActive matches current value (no data written, no log)', async () => {
      prisma.user.findUnique.mockResolvedValue(dbUser);
      prisma.user.update.mockResolvedValue(dbUser);

      await service.update('u1', { isActive: true }, 'admin1');

      expect(prisma.user.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: {} }),
      );
      expect(activityLogs.logUserStatusChanged).not.toHaveBeenCalled();
      expect(activityLogs.logUserUpdated).not.toHaveBeenCalled();
    });

    it('only a superadmin can grant FINANCE (security audit 2026-12-07)', async () => {
      prisma.user.findUnique.mockResolvedValue(dbUser);
      await expect(service.update('u1', { role: 'FINANCE' }, 'admin1')).rejects.toThrow('superadmin');
      await expect(service.update('u1', { role: 'FINANCE' }, 'admin1', { isSuperAdmin: false })).rejects.toThrow('superadmin');
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it('only a superadmin can remove FINANCE', async () => {
      prisma.user.findUnique.mockResolvedValue({ ...dbUser, role: 'FINANCE' });
      await expect(service.update('u1', { role: 'CUSTOMER' }, 'admin1')).rejects.toThrow('superadmin');
    });

    it('role change updates role and logs via logUserUpdated', async () => {
      prisma.user.findUnique.mockResolvedValue(dbUser);
      prisma.user.update.mockResolvedValue({ ...dbUser, role: 'FINANCE' });

      await service.update('u1', { role: 'FINANCE' }, 'admin1', { isSuperAdmin: true });

      expect(prisma.user.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: { role: 'FINANCE', tokenVersion: { increment: 1 } } }),
      );
      expect(activityLogs.logUserUpdated).toHaveBeenCalledWith(
        'u1',
        'admin1',
        'User One',
        { role: { old: 'CUSTOMER', new: 'FINANCE' } },
      );
    });

    // This endpoint is @Roles('ADMIN'), so anything it allows, every admin can
    // do. Minting or disabling an admin belongs to the superadmin screen.
    it('refuses to promote anyone to ADMIN — that is the superadmin screen', async () => {
      prisma.user.findUnique.mockResolvedValue(dbUser);

      await expect(service.update('u1', { role: 'ADMIN' }, 'admin1')).rejects.toThrow(
        ForbiddenException,
      );
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it('refuses to touch an existing admin at all', async () => {
      prisma.user.findUnique.mockResolvedValue({ ...dbUser, role: 'ADMIN' });

      await expect(service.update('u1', { isActive: false }, 'admin1')).rejects.toThrow(
        ForbiddenException,
      );
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it.each([
      ['CUSTOMER', 'TRADER'],
      ['CUSTOMER', 'CABIN_MANUFACTURER'],
      ['TRADER', 'CUSTOMER'],
      ['CABIN_MANUFACTURER', 'FINANCE'],
      ['TRADER', 'CABIN_MANUFACTURER'],
    ])('refuses %s -> %s (TraderProfile would go out of sync)', async (from, to) => {
      prisma.user.findUnique.mockResolvedValue({ ...dbUser, role: from });

      await expect(service.update('u1', { role: to }, 'admin1')).rejects.toThrow(
        BadRequestException,
      );
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it('still lets an admin deactivate a supplier account', async () => {
      prisma.user.findUnique.mockResolvedValue({ ...dbUser, role: 'TRADER' });
      prisma.user.update.mockResolvedValue({ ...dbUser, role: 'TRADER', isActive: false });

      await service.update('u1', { isActive: false, role: 'TRADER' }, 'admin1');
      expect(prisma.user.update).toHaveBeenCalled();
    });

    it('a failing activity logger never blocks the update', async () => {
      prisma.user.findUnique.mockResolvedValue(dbUser);
      prisma.user.update.mockResolvedValue({ ...dbUser, isActive: false });
      activityLogs.logUserStatusChanged.mockRejectedValue(new Error('log down'));
      const consoleSpy = jest.spyOn(console, 'error').mockImplementation();

      const result = await service.update('u1', { isActive: false }, 'admin1');

      expect(result.isActive).toBe(false);
      expect(prisma.user.update).toHaveBeenCalled();
      consoleSpy.mockRestore();
    });
  });
});
