import { BadRequestException, NotFoundException } from '@nestjs/common';
import { SettingsService } from './settings.service';
import { createMockPrisma } from '../../test/helpers/prisma.mock';

describe('SettingsService', () => {
  let prisma: ReturnType<typeof createMockPrisma>;
  let service: SettingsService;

  beforeEach(() => {
    prisma = createMockPrisma(['companySetting']);
    service = new SettingsService(prisma as any);
  });

  describe('getSetting', () => {
    it('throws NotFoundException for unknown key', async () => {
      prisma.companySetting.findUnique.mockResolvedValue(null);
      await expect(service.getSetting('nope')).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('getSettings', () => {
    it('filters by keys when provided', async () => {
      prisma.companySetting.findMany.mockResolvedValue([]);
      await service.getSettings(['a', 'b']);
      expect(prisma.companySetting.findMany).toHaveBeenCalledWith({
        where: { key: { in: ['a', 'b'] } },
      });
    });

    it('returns everything for an empty key list', async () => {
      prisma.companySetting.findMany.mockResolvedValue([]);
      await service.getSettings([]);
      expect(prisma.companySetting.findMany).toHaveBeenCalledWith();
    });
  });

  describe('setMultipleSettings', () => {
    it('rejects non-array input', async () => {
      await expect(
        service.setMultipleSettings('nope' as any),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('rejects an empty array', async () => {
      await expect(service.setMultipleSettings([])).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it('rejects when no entry has a valid key', async () => {
      await expect(
        service.setMultipleSettings([
          { key: '', value: 'x' },
          { key: '   ', value: 'y' },
          null as any,
        ]),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('upserts valid entries with trimmed keys and stringified values', async () => {
      prisma.companySetting.upsert.mockImplementation((args: any) => args);

      await service.setMultipleSettings([
        { key: '  company.name ', value: 'Montra' },
        { key: 'rate', value: 2.5 as any },
        { key: 'empty', value: null as any },
        { key: '', value: 'dropped' },
      ]);

      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(prisma.companySetting.upsert).toHaveBeenCalledTimes(3);
      expect(prisma.companySetting.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { key: 'company.name' },
          create: { key: 'company.name', value: 'Montra' },
        }),
      );
      expect(prisma.companySetting.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { key: 'rate' },
          create: { key: 'rate', value: '2.5' },
        }),
      );
      expect(prisma.companySetting.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { key: 'empty' },
          create: { key: 'empty', value: '' },
        }),
      );
    });

    it('translates transaction failures into BadRequestException', async () => {
      prisma.companySetting.upsert.mockImplementation((args: any) => args);
      prisma.$transaction.mockRejectedValue(
        Object.assign(new Error('boom'), { code: 'P2002', meta: { target: 'key' } }),
      );
      const consoleSpy = jest.spyOn(console, 'error').mockImplementation();

      await expect(
        service.setMultipleSettings([{ key: 'k', value: 'v' }]),
      ).rejects.toBeInstanceOf(BadRequestException);
      consoleSpy.mockRestore();
    });
  });

  describe('getCompanyInfo', () => {
    it('uses stored values when present and falls back otherwise', async () => {
      prisma.companySetting.findMany.mockResolvedValue([
        { key: 'company.name', value: 'Montra Lifts' },
        { key: 'company.phone', value: '+2010' },
      ]);

      const info = await service.getCompanyInfo();

      expect(info.name).toBe('Montra Lifts');
      expect(info.phone).toBe('+2010');
      // Fallbacks for keys with no stored setting (Montra-branded defaults):
      expect(info.tagline).toBe('سوق قطع غيار وتجهيزات المصاعد');
      expect(info.logo).toBe('');
      expect(info.email).toBe('support@montralift.com');
    });
  });
});
