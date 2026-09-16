import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { SupportService } from './support.service';
import { createMockPrisma } from '../../test/helpers/prisma.mock';

describe('SupportService', () => {
  let prisma: ReturnType<typeof createMockPrisma>;
  let notifications: { notifySupportTicketCreated: jest.Mock; create: jest.Mock };
  let service: SupportService;

  const ticket = {
    id: 'tk1',
    userId: 'owner1',
    title: 'Help',
    message: 'It broke',
    status: 'OPEN',
    user: { id: 'owner1', name: 'Owner', email: 'o@test.local' },
  };

  beforeEach(() => {
    prisma = createMockPrisma(['supportTicket', 'supportTicketMessage', 'traderProfile', 'user']);
    notifications = {
      notifySupportTicketCreated: jest.fn().mockResolvedValue(undefined),
      create: jest.fn().mockResolvedValue(undefined),
    };
    service = new SupportService(prisma as any, notifications as any);
  });

  describe('createTicket', () => {
    it('creates the ticket and notifies admins', async () => {
      prisma.supportTicket.create.mockResolvedValue(ticket);

      const result = await service.createTicket('owner1', {
        title: 'Help',
        message: 'It broke',
      } as any);

      expect(prisma.supportTicket.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ userId: 'owner1', title: 'Help' }),
        }),
      );
      expect(notifications.notifySupportTicketCreated).toHaveBeenCalledWith(
        'tk1',
        'owner1',
        'Owner',
      );
      expect(result).toEqual(ticket);
    });

    it('still returns the ticket when the notification fails', async () => {
      prisma.supportTicket.create.mockResolvedValue(ticket);
      notifications.notifySupportTicketCreated.mockRejectedValue(
        new Error('notifier down'),
      );
      const consoleSpy = jest.spyOn(console, 'error').mockImplementation();

      await expect(
        service.createTicket('owner1', { title: 'Help', message: 'x' } as any),
      ).resolves.toEqual(ticket);
      consoleSpy.mockRestore();
    });
  });

  describe('findAll', () => {
    it('ADMIN sees every ticket (no userId filter)', async () => {
      prisma.supportTicket.findMany.mockResolvedValue([]);
      await service.findAll('admin1', 'ADMIN');
      const args = prisma.supportTicket.findMany.mock.calls[0][0];
      expect(args.where).toBeUndefined();
      expect(args.include).toBeDefined();
    });

    it('non-admin is scoped to own tickets', async () => {
      prisma.supportTicket.findMany.mockResolvedValue([]);
      await service.findAll('owner1', 'CUSTOMER');
      expect(prisma.supportTicket.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { userId: 'owner1' } }),
      );
    });
  });

  describe('getTicket', () => {
    it('throws NotFoundException for unknown id', async () => {
      prisma.supportTicket.findUnique.mockResolvedValue(null);
      await expect(
        service.getTicket('ghost', 'owner1', 'CUSTOMER'),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('throws ForbiddenException for a non-owner non-admin', async () => {
      prisma.supportTicket.findUnique.mockResolvedValue(ticket);
      await expect(
        service.getTicket('tk1', 'intruder', 'CUSTOMER'),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('owner can read own ticket', async () => {
      prisma.supportTicket.findUnique.mockResolvedValue(ticket);
      await expect(
        service.getTicket('tk1', 'owner1', 'CUSTOMER'),
      ).resolves.toEqual(ticket);
    });

    it('ADMIN can read any ticket', async () => {
      prisma.supportTicket.findUnique.mockResolvedValue(ticket);
      await expect(
        service.getTicket('tk1', 'someone-else', 'ADMIN'),
      ).resolves.toEqual(ticket);
    });
  });

  describe('updateStatus', () => {
    it('rejects an unknown status without writing', async () => {
      await expect(service.updateStatus('tk1', 'NOPE')).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.supportTicket.update).not.toHaveBeenCalled();
    });

    it('notifies a trader owner via traderId, a customer via userId', async () => {
      prisma.supportTicket.findUnique.mockResolvedValue(ticket);
      prisma.supportTicket.update.mockResolvedValue({ ...ticket, status: 'PENDING' });
      prisma.traderProfile.findUnique.mockResolvedValueOnce({ id: 'tp1' }).mockResolvedValueOnce(null);
      await service.updateStatus('tk1', 'PENDING');
      await service.updateStatus('tk1', 'PENDING');
      expect(notifications.create.mock.calls[0][0]).toMatchObject({ traderId: 'tp1', link: '/dashboard/support/tk1' });
      expect(notifications.create.mock.calls[1][0]).toMatchObject({ userId: 'owner1', link: '/support/tk1' });
    });

    it('writes the new status', async () => {
      prisma.supportTicket.findUnique.mockResolvedValue(ticket);
      prisma.supportTicket.update.mockResolvedValue({ ...ticket, status: 'RESOLVED' });
      const result = await service.updateStatus('tk1', 'RESOLVED');
      expect(prisma.supportTicket.update).toHaveBeenCalledWith({
        where: { id: 'tk1' },
        data: { status: 'RESOLVED' },
      });
      expect(result.status).toBe('RESOLVED');
    });
  });
});
