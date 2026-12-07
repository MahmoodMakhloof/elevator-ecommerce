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

  describe('createTicket attachments (security audit 2026-12-07)', () => {
    const API = 'https://api.montralift.com';
    let prev: string | undefined;
    const withApi = async (fn: () => Promise<void>) => {
      prev = process.env.BACKEND_URL;
      process.env.BACKEND_URL = API;
      try {
        await fn();
      } finally {
        if (prev === undefined) delete process.env.BACKEND_URL;
        else process.env.BACKEND_URL = prev;
      }
    };

    it('accepts our uploaded images (JSON array string) and stores a clean JSON array', () =>
      withApi(async () => {
        prisma.supportTicket.create.mockResolvedValue(ticket);
        const urls = [`${API}/uploads/1700000000000-abc1.jpg`, '/uploads/legacy.png'];
        await service.createTicket('owner1', { title: 'Help', message: 'x', attachments: JSON.stringify(urls) } as any);
        expect(prisma.supportTicket.create.mock.calls[0][0].data.attachments).toBe(JSON.stringify(urls));
      }));

    it.each([
      ['a foreign host', JSON.stringify(['https://evil.example/uploads/x.jpg'])],
      ['a non-image file', JSON.stringify(['https://api.montralift.com/uploads/x.html'])],
      ['a single foreign URL', 'https://evil.example/pixel.gif'],
      ['broken JSON', '[not json'],
      ['more than 4 photos', JSON.stringify([1, 2, 3, 4, 5].map((n) => `https://api.montralift.com/uploads/p${n}.jpg`))],
    ])('refuses %s', (_label, attachments) =>
      withApi(async () => {
        await expect(service.createTicket('owner1', { title: 'Help', message: 'x', attachments } as any)).rejects.toBeInstanceOf(BadRequestException);
        expect(prisma.supportTicket.create).not.toHaveBeenCalled();
      }));

    it('no attachments stores null', async () => {
      prisma.supportTicket.create.mockResolvedValue(ticket);
      await service.createTicket('owner1', { title: 'Help', message: 'x' } as any);
      expect(prisma.supportTicket.create.mock.calls[0][0].data.attachments).toBeNull();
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

  describe('reply attachments', () => {
    const API = 'https://api.montralift.com';
    const photo = (n: number) => `${API}/uploads/1700000000000-abc${n}.jpg`;
    let prevBackend: string | undefined;

    beforeEach(() => {
      prevBackend = process.env.BACKEND_URL;
      process.env.BACKEND_URL = API;
      prisma.supportTicket.findUnique.mockResolvedValue(ticket);
      prisma.supportTicket.update.mockResolvedValue(ticket);
      prisma.traderProfile.findUnique.mockResolvedValue(null);
      prisma.supportTicketMessage.create.mockImplementation(async ({ data }: any) => ({
        id: 'm1',
        createdAt: new Date('2026-12-07T10:00:00Z'),
        ...data,
      }));
    });

    const restore = () => {
      if (prevBackend === undefined) delete process.env.BACKEND_URL;
      else process.env.BACKEND_URL = prevBackend;
    };

    it('stores up to 4 uploaded photos and returns them on the reply', async () => {
      const urls = [photo(1), photo(2), '/uploads/legacy.png', photo(1)];
      const res = await service.addMessage('tk1', 'owner1', 'CUSTOMER', 'see photos', urls);
      const data = prisma.supportTicketMessage.create.mock.calls[0][0].data;
      expect(data.attachments).toEqual([photo(1), photo(2), '/uploads/legacy.png']);
      expect(res.attachments).toEqual([photo(1), photo(2), '/uploads/legacy.png']);
      restore();
    });

    it('accepts a photo-only reply (empty text)', async () => {
      const res = await service.addMessage('tk1', 'owner1', 'CUSTOMER', '', [photo(1)]);
      expect(res.body).toBe('');
      expect(res.attachments).toEqual([photo(1)]);
      restore();
    });

    it('admin replies may carry photos too', async () => {
      const res = await service.addMessage('tk1', 'admin1', 'ADMIN', 'fixed', [photo(3)]);
      expect(res.attachments).toEqual([photo(3)]);
      expect(notifications.create).toHaveBeenCalled();
      restore();
    });

    it('refuses more than 4 photos', async () => {
      await expect(
        service.addMessage('tk1', 'owner1', 'CUSTOMER', 'x', [photo(1), photo(2), photo(3), photo(4), photo(5)]),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.supportTicketMessage.create).not.toHaveBeenCalled();
      restore();
    });

    it('refuses URLs that are not our uploads (foreign host, other tree, traversal)', async () => {
      for (const bad of [
        'https://evil.example.com/uploads/a.jpg',
        `${API}/files/receipts/a.png`,
        `${API}/uploads/../secret`,
        'javascript:alert(1)',
      ]) {
        await expect(service.addMessage('tk1', 'owner1', 'CUSTOMER', 'x', [bad])).rejects.toBeInstanceOf(
          BadRequestException,
        );
      }
      expect(prisma.supportTicketMessage.create).not.toHaveBeenCalled();
      restore();
    });

    it('refuses an empty reply with no photos', async () => {
      await expect(service.addMessage('tk1', 'owner1', 'CUSTOMER', '  ', [])).rejects.toBeInstanceOf(
        BadRequestException,
      );
      restore();
    });

    it('thread responses include each message attachments (empty array when none)', async () => {
      prisma.supportTicketMessage.findMany.mockResolvedValue([
        { id: 'a', ticketId: 'tk1', authorUserId: 'owner1', authorRole: 'CUSTOMER', body: 'hi', attachments: null, createdAt: new Date() },
        { id: 'b', ticketId: 'tk1', authorUserId: 'admin1', authorRole: 'ADMIN', body: '', attachments: [photo(1)], createdAt: new Date() },
      ]);
      prisma.user.findMany.mockResolvedValue([{ id: 'owner1', name: 'Owner' }]);
      const thread = await service.getMessages('tk1', 'owner1', 'CUSTOMER');
      expect(thread.map((m: any) => m.attachments)).toEqual([[], [photo(1)]]);
      restore();
    });
  });
});
