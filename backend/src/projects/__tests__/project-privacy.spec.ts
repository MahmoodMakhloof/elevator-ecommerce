import {
  anonymizeOfferForClient,
  isProjectRevealed,
  maskBomItemForClient,
  stripBomInternals,
  maskItemForClient,
  offerAlias,
  stripInternalOfferCosts,
} from '../project-privacy';

/**
 * Disintermediation guard (docs/BREAK-THE-SYSTEM-CASES.md, case 2): before a
 * project is awarded, customers must not see item brands/models, supplier
 * identities, per-line prices, or the platform's internal supplier costs.
 */
describe('project-privacy', () => {
  describe('isProjectRevealed', () => {
    it('hidden for a draft project without orders', () => {
      expect(isProjectRevealed({ status: 'DRAFT', projectOrders: [] })).toBe(false);
    });

    it('revealed once the project is ORDERED', () => {
      expect(isProjectRevealed({ status: 'ORDERED', projectOrders: [] })).toBe(true);
    });

    it('revealed once any project order exists, regardless of status', () => {
      expect(
        isProjectRevealed({ status: 'QUOTED', projectOrders: [{ id: 'o1' }] }),
      ).toBe(true);
    });

    it('treats missing relations as not revealed', () => {
      expect(isProjectRevealed({ status: 'DRAFT' })).toBe(false);
      expect(isProjectRevealed(null as any)).toBe(false);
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

  describe('stripInternalOfferCosts', () => {
    it('removes supplier cost fields (= platform margin) at every level', () => {
      const offer = {
        id: 'offer-1',
        totalPrice: 500,
        supplierTotalPrice: 400,
        items: [
          {
            id: 'line-1',
            unitPrice: 125,
            totalPrice: 250,
            supplierUnitPrice: 100,
            supplierTotalPrice: 200,
          },
        ],
      };
      const stripped = stripInternalOfferCosts(offer);
      expect(stripped.supplierTotalPrice).toBeUndefined();
      expect(stripped.items[0].supplierUnitPrice).toBeUndefined();
      expect(stripped.items[0].supplierTotalPrice).toBeUndefined();
      // Client-facing prices survive (post-award view)
      expect(stripped.totalPrice).toBe(500);
      expect(stripped.items[0].unitPrice).toBe(125);
    });
  });

  describe('anonymizeOfferForClient', () => {
    const offer = {
      id: 'offer-1',
      rank: 2,
      type: 'COMPOSITE',
      supplierCount: 2,
      supplierId: null,
      supplier: null,
      totalPrice: 500,
      supplierTotalPrice: 400,
      currency: 'EGP',
      deliveryEstimateDays: 7,
      items: [
        {
          id: 'line-1',
          bomItemId: 'bom-1',
          itemId: 'item-1',
          quantity: 2,
          leadTimeDays: 5,
          unitPrice: 125,
          totalPrice: 250,
          supplierUnitPrice: 100,
          supplierTotalPrice: 200,
          supplierId: 'sup-1',
          supplier: {
            id: 'sup-1',
            companyName: 'Acme Elevators',
            city: 'Cairo',
            isVerified: true,
            rating: 4.5,
          },
          item: {
            id: 'item-1',
            name: 'Fermator 40/10',
            brand: 'Fermator',
            category: { id: 'c1', name: 'Doors' },
          },
          bomItem: {
            id: 'bom-1',
            productRole: 'Landing Doors',
            item: { id: 'item-1', name: 'Fermator 40/10', brand: 'Fermator' },
          },
        },
        {
          id: 'line-2',
          bomItemId: 'bom-2',
          itemId: 'item-2',
          quantity: 1,
          leadTimeDays: 7,
          unitPrice: 250,
          totalPrice: 250,
          supplierUnitPrice: 200,
          supplierTotalPrice: 200,
          supplierId: 'sup-2',
          supplier: { id: 'sup-2', companyName: 'Beta Lifts', isVerified: false },
          item: null,
          bomItem: null,
        },
      ],
    };

    it('removes supplier identity and adds a rank-based alias', () => {
      const anon = anonymizeOfferForClient(offer);
      expect(anon.supplier).toBeNull();
      expect(anon.supplierId).toBeNull();
      expect(anon.supplierAlias).toBe('B');
      expect(JSON.stringify(anon)).not.toContain('Acme');
      expect(JSON.stringify(anon)).not.toContain('Beta');
      expect(JSON.stringify(anon)).not.toContain('sup-1');
    });

    it('removes per-line prices and internal supplier costs, keeps the total', () => {
      const anon = anonymizeOfferForClient(offer);
      expect(anon.totalPrice).toBe(500);
      expect(anon.supplierTotalPrice).toBeUndefined();
      for (const line of anon.items) {
        expect(line.unitPrice).toBeUndefined();
        expect(line.totalPrice).toBeUndefined();
        expect(line.supplierUnitPrice).toBeUndefined();
        expect(line.supplierTotalPrice).toBeUndefined();
      }
    });

    it('keeps anonymous per-offer supplier numbers and trust signals on lines', () => {
      const anon = anonymizeOfferForClient(offer);
      expect(anon.items[0].supplierNumber).toBe(1);
      expect(anon.items[1].supplierNumber).toBe(2);
      expect(anon.items[0].supplierId).toBeNull();
      expect(anon.items[0].supplier).toEqual({ isVerified: true, rating: 4.5 });
      expect(anon.items[1].supplier).toEqual({ isVerified: false, rating: null });
    });

    it('masks item identities down to the generic BOM role', () => {
      const anon = anonymizeOfferForClient(offer);
      expect(anon.items[0].itemId).toBeNull();
      expect(anon.items[0].item.name).toBe(offer.items[0].item.name);
      expect(anon.items[0].item.brand).toBeUndefined();
      expect(anon.items[0].bomItem.item.name).toBe(offer.items[0].bomItem.item.name);
      expect(anon.items[1].item).toBeNull();
    });

    it('keeps quantities, lead times and delivery estimate (needed to compare offers)', () => {
      const anon = anonymizeOfferForClient(offer);
      expect(anon.deliveryEstimateDays).toBe(7);
      expect(anon.items[0].quantity).toBe(2);
      expect(anon.items[0].leadTimeDays).toBe(5);
    });
  });

  describe('offerAlias', () => {
    it('maps ranks to letters and clamps out-of-range ranks', () => {
      expect(offerAlias(1)).toBe('A');
      expect(offerAlias(3)).toBe('C');
      expect(offerAlias(undefined)).toBe('A');
      expect(offerAlias(99)).toBe('Z');
    });
  });
});
