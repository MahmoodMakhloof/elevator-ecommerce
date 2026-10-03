import { TradersProjectsService } from './traders-projects.service';

describe('TradersProjectsService.getTraderProjectDetails — BOM internals', () => {
  const bomRow = {
    id: 'bom-1', projectId: 'proj-1', itemId: 'item-1', quantity: 1,
    candidateItemIds: ['item-1', 'item-2'], customerPinned: true,
  };
  const project = {
    id: 'proj-1', name: 'P', description: null, status: 'ORDERED',
    buildingsCount: 1, floorsPerBuilding: 6, elevatorsCount: 1, bomConfirmedAt: new Date(),
    installer: { id: 'u', name: 'n', email: 'e', phone: 'p' },
    bomItems: [bomRow],
    projectOrders: [{ id: 'po-1', items: [{ bomItemId: 'bom-1', itemId: 'item-1', totalPrice: 10 }] }],
    specifications: [],
    offers: [{ id: 'off-1', items: [{ id: 'oi-1', itemId: 'item-1', totalPrice: 10, bomItem: { ...bomRow } }] }],
    createdAt: new Date(), updatedAt: new Date(),
  };

  it('never returns candidateItemIds or customerPinned anywhere in the payload', async () => {
    const prisma: any = { project: { findFirst: jest.fn().mockResolvedValue(project) } };
    const service = new TradersProjectsService(prisma);
    const res = await service.getTraderProjectDetails('trader-1', 'proj-1');
    const json = JSON.stringify(res);
    expect(json).not.toContain('candidateItemIds');
    expect(json).not.toContain('customerPinned');
    expect(res.acceptedOffer!.items[0].bomItem).toMatchObject({ id: 'bom-1', itemId: 'item-1' });
  });
});
