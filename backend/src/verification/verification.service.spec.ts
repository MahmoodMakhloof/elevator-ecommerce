import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { createMockPrisma } from '../../test/helpers/prisma.mock';
import { VerificationService } from './verification.service';

/**
 * The verification state machine: PENDING → APPROVED | REJECTED, one pending
 * application at a time, only an approval changes what traders see
 * (User.proType), and a revoke takes the badge back.
 */
describe('VerificationService', () => {
  const NOW = new Date('2026-12-01T10:00:00Z');
  const DOC = (n: number) => `https://api.montralift.com/api/v1/files/verification/17330000000${n}-abcdef0${n}.jpg`;
  const EG = {
    code: 'EG',
    proDocs: { TECHNICIAN: ['NATIONAL_ID', 'PROFESSION_PROOF'], COMPANY: ['COMMERCIAL_REGISTER', 'TAX_CARD'] },
  };

  let prisma: ReturnType<typeof createMockPrisma>;
  let notifications: { create: jest.Mock };
  let geo: { country: jest.Mock };
  let push: { sendToUsers: jest.Mock };
  let service: VerificationService;

  beforeEach(() => {
    delete process.env.API_PREFIX;
    prisma = createMockPrisma(['user', 'customerVerification', 'uploadedAsset']);
    notifications = { create: jest.fn().mockResolvedValue({}) };
    geo = { country: jest.fn(async (code: string) => (String(code).toUpperCase() === 'EG' ? EG : null)) };
    push = { sendToUsers: jest.fn().mockResolvedValue(new Set()) };
    service = new VerificationService(prisma as any, notifications as any, geo as any, push as any);
  });

  describe('submit', () => {
    const technician = {
      type: 'TECHNICIAN' as const,
      countryCode: 'EG',
      documents: [
        { kind: 'NATIONAL_ID', url: DOC(1) },
        { kind: 'PROFESSION_PROOF', url: DOC(2) },
      ],
    };

    const ownsBoth = () => {
      prisma.customerVerification.findFirst.mockResolvedValue(null);
      prisma.uploadedAsset.findMany.mockResolvedValue([{ filename: '173300000001-abcdef01.jpg' }, { filename: '173300000002-abcdef02.jpg' }]);
    };

    it('creates a PENDING application, attaches the documents and tells the admins', async () => {
      ownsBoth();
      prisma.customerVerification.create.mockResolvedValue({ id: 'v1', status: 'PENDING' });
      prisma.uploadedAsset.updateMany.mockResolvedValue({ count: 2 });
      prisma.user.findUnique.mockResolvedValue({ name: 'أحمد' });

      await expect(service.submit('u1', technician as any)).resolves.toEqual({ id: 'v1', status: 'PENDING' });

      expect(prisma.uploadedAsset.findMany.mock.calls[0][0].where).toMatchObject({
        filename: { in: ['173300000001-abcdef01.jpg', '173300000002-abcdef02.jpg'] },
        kind: 'VERIFICATION_DOC',
        uploaderId: 'u1',
        deletedAt: null,
      });
      expect(prisma.customerVerification.create.mock.calls[0][0].data).toMatchObject({
        userId: 'u1',
        type: 'TECHNICIAN',
        companyName: null,
        countryCode: 'EG',
        documents: technician.documents,
      });
      expect(prisma.uploadedAsset.updateMany.mock.calls[0][0].where).toMatchObject({ attachedAt: null });
      // Applying says what the person is; somebody verified already keeps their role until the approval.
      expect(prisma.user.updateMany).toHaveBeenCalledWith({ where: { id: 'u1', proType: null }, data: { declaredRole: 'TECHNICIAN' } });
      expect(notifications.create).toHaveBeenCalledTimes(1);
      expect(notifications.create.mock.calls[0][0]).toMatchObject({ type: 'PRO_VERIFICATION_SUBMITTED', link: '/dashboard/verifications/v1' });
      expect(notifications.create.mock.calls[0][0].userId).toBeUndefined();
    });

    it('refuses an unknown country and a company without a name', async () => {
      await expect(service.submit('u1', { ...technician, countryCode: 'ZZ' } as any)).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        service.submit('u1', { type: 'COMPANY', countryCode: 'EG', documents: [{ kind: 'COMMERCIAL_REGISTER', url: DOC(1) }] } as any),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.customerVerification.create).not.toHaveBeenCalled();
    });

    it('allows one pending application at a time', async () => {
      prisma.customerVerification.findFirst.mockResolvedValue({ id: 'v0' });
      await expect(service.submit('u1', technician as any)).rejects.toBeInstanceOf(ConflictException);
    });

    it('accepts only private verification uploads of this user', async () => {
      prisma.customerVerification.findFirst.mockResolvedValue(null);
      const foreign = { ...technician, documents: [{ kind: 'NATIONAL_ID', url: 'https://evil.example/id.jpg' }, technician.documents[1]] };
      await expect(service.submit('u1', foreign as any)).rejects.toBeInstanceOf(BadRequestException);

      const receipt = { ...technician, documents: [{ kind: 'NATIONAL_ID', url: '/api/v1/files/receipts/173300000001-abcdef01.jpg' }, technician.documents[1]] };
      await expect(service.submit('u1', receipt as any)).rejects.toBeInstanceOf(BadRequestException);

      // Someone else's upload (or a deleted one) is not found for this user.
      prisma.uploadedAsset.findMany.mockResolvedValue([{ filename: '173300000001-abcdef01.jpg' }]);
      await expect(service.submit('u1', technician as any)).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.customerVerification.create).not.toHaveBeenCalled();
    });

    it('requires the documents the country asks for', async () => {
      prisma.customerVerification.findFirst.mockResolvedValue(null);
      prisma.uploadedAsset.findMany.mockResolvedValue([{ filename: '173300000001-abcdef01.jpg' }]);
      const err = await service
        .submit('u1', { ...technician, documents: [technician.documents[0]] } as any)
        .catch((e) => e);
      expect(err).toBeInstanceOf(BadRequestException);
      expect(String(err.message)).toContain('PROFESSION_PROOF');
    });

    it('still succeeds when the admin notice fails', async () => {
      ownsBoth();
      prisma.customerVerification.create.mockResolvedValue({ id: 'v1', status: 'PENDING' });
      prisma.uploadedAsset.updateMany.mockResolvedValue({ count: 2 });
      prisma.user.findUnique.mockResolvedValue({ name: 'x' });
      notifications.create.mockRejectedValue(new Error('down'));
      await expect(service.submit('u1', technician as any)).resolves.toEqual({ id: 'v1', status: 'PENDING' });
    });
  });

  describe('approve', () => {
    const pending = { id: 'v1', userId: 'u1', type: 'COMPANY', companyName: 'شركة النور', status: 'PENDING' };

    it('PENDING → APPROVED: sets the badge and tells the customer (in-app + push)', async () => {
      prisma.customerVerification.findUnique.mockResolvedValue(pending);
      prisma.customerVerification.updateMany.mockResolvedValue({ count: 1 });
      prisma.user.update.mockResolvedValue({});
      prisma.user.findUnique.mockResolvedValue({ locale: 'en' });

      await expect(service.approve('v1', 'admin1', NOW)).resolves.toEqual({ id: 'v1', status: 'APPROVED' });
      expect(prisma.customerVerification.updateMany).toHaveBeenCalledWith({
        where: { id: 'v1', status: 'PENDING' },
        data: { status: 'APPROVED', reviewedById: 'admin1', reviewedAt: NOW },
      });
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 'u1' },
        data: { proType: 'COMPANY', proCompanyName: 'شركة النور', proVerifiedAt: NOW },
      });
      // The role becomes the approved type (a technician approved as a company); an explicit OWNER is kept.
      expect(prisma.user.updateMany).toHaveBeenCalledWith({
        where: { id: 'u1', OR: [{ declaredRole: null }, { declaredRole: { in: ['TECHNICIAN', 'COMPANY'] } }] },
        data: { declaredRole: 'COMPANY' },
      });
      expect(notifications.create.mock.calls[0][0]).toMatchObject({ userId: 'u1', type: 'PRO_VERIFICATION_REVIEWED', link: '/profile/verification' });
      expect(push.sendToUsers.mock.calls[0][0]).toEqual(['u1']);
      const pushed = push.sendToUsers.mock.calls[0][1]('ar');
      expect(pushed.data).toEqual({ screen: 'verification' });
      expect(typeof pushed.title).toBe('string');
      // No service profile yet: the notice says to create it (nothing reaches the company before that).
      expect(pushed.body).toBe('شركتك الآن موثّقة. أنشئ ملفها لتصلك طلبات العملاء والمناقصات.');
      expect(notifications.create.mock.calls[0][0].message).toContain('Create its profile');
    });

    it('does not ask an account with a service profile to create it', async () => {
      prisma.customerVerification.findUnique.mockResolvedValue({ ...pending, type: 'TECHNICIAN' });
      prisma.customerVerification.updateMany.mockResolvedValue({ count: 1 });
      prisma.user.update.mockResolvedValue({});
      prisma.user.findUnique.mockResolvedValue({ locale: 'ar', serviceProviderProfile: { id: 'p1' } });
      await service.approve('v1', 'admin1', NOW);
      expect(notifications.create.mock.calls[0][0].message).toBe('أنت الآن فني موثّق، وتظهر الشارة في ملفك وعروضك.');
    });

    it('refuses an unknown or already reviewed application', async () => {
      prisma.customerVerification.findUnique.mockResolvedValueOnce(null);
      await expect(service.approve('nope', 'admin1', NOW)).rejects.toBeInstanceOf(NotFoundException);
      prisma.customerVerification.findUnique.mockResolvedValueOnce({ ...pending, status: 'REJECTED' });
      await expect(service.approve('v1', 'admin1', NOW)).rejects.toBeInstanceOf(ConflictException);
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it('loses cleanly to a concurrent review (no badge)', async () => {
      prisma.customerVerification.findUnique.mockResolvedValue(pending);
      prisma.customerVerification.updateMany.mockResolvedValue({ count: 0 });
      await expect(service.approve('v1', 'admin1', NOW)).rejects.toBeInstanceOf(ConflictException);
      expect(prisma.user.update).not.toHaveBeenCalled();
      expect(notifications.create).not.toHaveBeenCalled();
    });

    it('a failing notice does not undo the approval', async () => {
      prisma.customerVerification.findUnique.mockResolvedValue(pending);
      prisma.customerVerification.updateMany.mockResolvedValue({ count: 1 });
      prisma.user.update.mockResolvedValue({});
      prisma.user.findUnique.mockRejectedValue(new Error('db blip'));
      await expect(service.approve('v1', 'admin1', NOW)).resolves.toEqual({ id: 'v1', status: 'APPROVED' });
    });
  });

  describe('reject', () => {
    it('PENDING → REJECTED with the reason the customer reads; badge untouched', async () => {
      prisma.customerVerification.updateMany.mockResolvedValue({ count: 1 });
      prisma.customerVerification.findUnique.mockResolvedValue({ userId: 'u1', type: 'TECHNICIAN' });
      prisma.user.findUnique.mockResolvedValue({ locale: 'ar' });
      await expect(service.reject('v1', 'admin1', 'الصورة غير واضحة', NOW)).resolves.toEqual({ id: 'v1', status: 'REJECTED' });
      expect(prisma.customerVerification.updateMany).toHaveBeenCalledWith({
        where: { id: 'v1', status: 'PENDING' },
        data: { status: 'REJECTED', rejectionReason: 'الصورة غير واضحة', reviewedById: 'admin1', reviewedAt: NOW },
      });
      expect(prisma.user.update).not.toHaveBeenCalled();
      expect(prisma.user.updateMany).not.toHaveBeenCalled();
      expect(notifications.create.mock.calls[0][0].message).toContain('الصورة غير واضحة');
    });

    it('409 for a reviewed application, 404 for an unknown one', async () => {
      prisma.customerVerification.updateMany.mockResolvedValue({ count: 0 });
      prisma.customerVerification.findUnique.mockResolvedValueOnce({ id: 'v1' });
      await expect(service.reject('v1', 'admin1', 'x', NOW)).rejects.toBeInstanceOf(ConflictException);
      prisma.customerVerification.findUnique.mockResolvedValueOnce(null);
      await expect(service.reject('v2', 'admin1', 'x', NOW)).rejects.toBeInstanceOf(NotFoundException);
      expect(notifications.create).not.toHaveBeenCalled();
    });
  });

  describe('revoke', () => {
    it('clears the badge of a verified user', async () => {
      prisma.user.updateMany.mockResolvedValue({ count: 1 });
      await expect(service.revoke('u1')).resolves.toEqual({ revoked: true });
      expect(prisma.user.updateMany).toHaveBeenCalledWith({
        where: { id: 'u1', proType: { not: null } },
        data: { proType: null, proCompanyName: null, proVerifiedAt: null },
      });
    });

    it('404 when there is no badge to take', async () => {
      prisma.user.updateMany.mockResolvedValue({ count: 0 });
      await expect(service.revoke('u1')).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('mine', () => {
    it('returns the badge, the latest application and the documents my country asks for', async () => {
      prisma.user.findUnique.mockResolvedValue({ proType: null, proCompanyName: null, proVerifiedAt: null, countryCode: null });
      prisma.customerVerification.findFirst.mockResolvedValue(null);
      await expect(service.mine('u1')).resolves.toEqual({
        proType: null,
        companyName: null,
        verifiedAt: null,
        latest: null,
        requiredDocuments: EG.proDocs,
      });
      expect(geo.country).toHaveBeenCalledWith('EG');
    });

    it('404 for an unknown user', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      await expect(service.mine('ghost')).rejects.toBeInstanceOf(NotFoundException);
    });
  });
});
