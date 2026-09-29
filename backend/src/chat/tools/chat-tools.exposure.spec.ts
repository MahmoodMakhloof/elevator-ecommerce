import { ChatToolsService } from './chat-tools.service';
import { createMockPrisma } from '../../../test/helpers/prisma.mock';

/**
 * The chatbot is a PUBLIC, unauthenticated surface.
 *
 * searchParts filtered on isActive ("it must not recommend a product the
 * storefront hides"), but getPartDetails and addToCart looked the item up by
 * id with no such filter — so anyone holding an id could read a deactivated
 * product straight out of the bot. All three also handed back the winning
 * supplier's id, which lets an outsider map supplier to catalogue: exactly the
 * disintermediation the project's item-token work exists to prevent.
 */
describe('ChatToolsService public exposure', () => {
  let prisma: ReturnType<typeof createMockPrisma>;
  let pricing: { getItemPrice: jest.Mock };
  let service: ChatToolsService;

  beforeEach(() => {
    prisma = createMockPrisma(['item', 'category']);
    pricing = {
      getItemPrice: jest.fn().mockResolvedValue({
        finalPrice: 1200,
        selectedSupplierId: 'tp1',
        stockAvailability: { totalStock: 4, lowestLeadTime: 3 },
      }),
    };
    service = new ChatToolsService(prisma as any, pricing as any, {} as any);
  });

  const activeItem = {
    id: 'i1',
    name: 'Door Sensor',
    nameAr: 'حساس باب',
    images: [],
    category: { nameAr: 'أبواب' },
  };

  it('will not reveal a hidden product through getPartDetails', async () => {
    prisma.item.findFirst.mockResolvedValue(null);

    const result = await service.getPartDetails({ itemId: 'hidden' });

    expect(result).toBeNull();
    expect(prisma.item.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ id: 'hidden', isActive: true }),
      }),
    );
  });

  it('will not add a hidden product to the cart', async () => {
    prisma.item.findFirst.mockResolvedValue(null);

    const result = await service.addToCart({ itemId: 'hidden' });

    expect(result.ok).toBe(false);
    expect(prisma.item.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ id: 'hidden', isActive: true }),
      }),
    );
  });

  it('never leaks the supplier id to an anonymous caller', async () => {
    prisma.item.findMany.mockResolvedValue([activeItem]);
    prisma.item.findFirst.mockResolvedValue(activeItem);

    const [found] = await service.searchParts({ query: 'حساس' });
    const detail = await service.getPartDetails({ itemId: 'i1' });
    const cart = await service.addToCart({ itemId: 'i1', quantity: 2 });

    expect(found).not.toHaveProperty('supplierId');
    expect(detail).not.toHaveProperty('supplierId');
    expect(cart.action).not.toHaveProperty('supplierId');
  });

  it('still returns what the shopper actually needs', async () => {
    prisma.item.findMany.mockResolvedValue([activeItem]);

    const [found] = await service.searchParts({ query: 'حساس' });

    expect(found).toEqual(
      expect.objectContaining({ itemId: 'i1', price: 1200, inStock: true }),
    );
  });
});
