import {
  maskBomItemForClient,
  stripBomInternals,
  maskItemForClient,
  stripLegacyAward,
} from '../project-privacy';

/**
 * Disintermediation guard (docs/BREAK-THE-SYSTEM-CASES.md, case 2): customers see
 * catalog names on BOM lines, never brands/specs/raw ids, nor the legacy awarded supplier.
 */
describe('project-privacy', () => {
  describe('stripLegacyAward', () => {
    it('drops the legacy awarded supplier and keeps the rest', () => {
      const out = stripLegacyAward({
        id: 'p1',
        name: 'Tower',
        assignedTraderId: 't1',
        assignedTrader: { id: 't1', companyName: 'X' },
      });
      expect(out).toEqual({ id: 'p1', name: 'Tower' });
    });
  });

  describe('maskItemForClient', () => {
    const item = {
      id: 'item-1',
      name: 'Montanari MGX25 Gearless 6.3kW',
      nameAr: 'مونتاناري MGX25',
      brand: 'Montanari',
      description: 'Part no. MGX25-63-IT',
      specifications: { partNumber: 'MGX25-63' },
      images: ['a.jpg'],
      categoryId: 'cat-1',
      category: { id: 'cat-1', name: 'Traction Machines', nameAr: 'ماكينات جر' },
    };

    it('drops brand, description and specifications; keeps one catalog image', () => {
      const masked = maskItemForClient(item);
      expect(masked.brand).toBeUndefined();
      expect(masked.description).toBeUndefined();
      expect((masked as any).specifications).toBeUndefined();
      expect((masked as any).images).toEqual(['a.jpg']);
      expect(masked.masked).toBe(false);
    });

    it('shows catalog names and uses a category fallback for unnamed materials', () => {
      expect(maskItemForClient(item, 'Traction machine 6.3kW').name).toBe(
        item.name,
      );
      expect(maskItemForClient(item).name).toBe(item.name);
      expect(maskItemForClient({ ...item, name: null }).name).toBe('Traction Machines');
      expect(maskItemForClient(item).nameAr).toBe(item.nameAr);
    });

    it('passes through null/undefined', () => {
      expect(maskItemForClient(null)).toBeNull();
      expect(maskItemForClient(undefined)).toBeUndefined();
    });
  });

  describe('maskBomItemForClient', () => {
    it('masks the resolved item using the generic BOM role', () => {
      const bomItem = {
        id: 'bom-1',
        productRole: 'Landing Doors',
        quantity: 12,
        item: { id: 'item-1', name: 'Fermator 40/10 Automatic', brand: 'Fermator' },
      };
      const masked = maskBomItemForClient(bomItem);
      expect(masked.item.name).toBe(bomItem.item.name);
      expect(masked.item.brand).toBeUndefined();
      expect(masked.item.masked).toBe(false);
      expect(masked.quantity).toBe(12); // quantities stay visible
    });

    it('leaves BOM lines without a resolved item untouched', () => {
      const bomItem = { id: 'bom-1', productRole: 'machine', item: null };
      expect(maskBomItemForClient(bomItem)).toEqual(bomItem);
    });

    it('never exposes candidateItemIds or customerPinned (masked, item-less and revealed)', () => {
      const line = {
        id: 'bom-1',
        projectId: 'p1',
        itemId: 'item-1',
        productRole: 'machine',
        candidateItemIds: ['item-1', 'item-2'],
        customerPinned: true,
        item: { id: 'item-1', name: 'M', brand: 'X' },
      };
      for (const out of [
        maskBomItemForClient(line),
        maskBomItemForClient({ ...line, item: null }),
        stripBomInternals(line),
      ]) {
        expect(out).not.toHaveProperty('candidateItemIds');
        expect(out).not.toHaveProperty('customerPinned');
      }
    });
  });
});
