import { DeliveryConfirmationType } from '@prisma/client';
import { DeliveryNotesController } from './delivery-notes.controller';

/**
 * A supplier's confirmation is always VENDOR_CLICK — a client-supplied
 * confirmationType would let a trader pass their own click off as the
 * customer's acknowledgement (which releases held money early). And the
 * customer's acknowledgement returns the customer view, never the commission
 * record.
 */
describe('DeliveryNotesController', () => {
  let service: any;
  let prisma: any;
  let controller: DeliveryNotesController;

  beforeEach(() => {
    service = {
      confirmDelivery: jest.fn().mockResolvedValue({
        updatedNote: { id: 'dn-1' },
        commissionRecord: { id: 'cr-1', margin: 300, status: 'ACCRUED' },
      }),
      getDeliveryNote: jest.fn().mockResolvedValue({ id: 'dn-1', orderId: 'order-1' }),
      toCustomerDeliveryNoteView: jest.fn((n: any) => ({ view: n.id })),
    };
    prisma = {
      traderProfile: { findUnique: jest.fn().mockResolvedValue({ id: 'trader-1' }) },
      deliveryNote: { findUnique: jest.fn().mockResolvedValue({ id: 'dn-1', deliveredBy: 'trader-1' }) },
      order: { findUnique: jest.fn().mockResolvedValue({ id: 'order-1', userId: 'cust-1' }) },
    };
    controller = new DeliveryNotesController(service, prisma);
  });

  it('ignores a trader-supplied confirmationType', async () => {
    await controller.confirmDelivery('dn-1', { id: 'u-1', role: 'TRADER' }, {
      confirmationType: DeliveryConfirmationType.CLIENT_ACK,
    });
    expect(service.confirmDelivery).toHaveBeenCalledWith(
      'dn-1',
      DeliveryConfirmationType.VENDOR_CLICK,
      // actorId names who really acted (the team member when one acts for the business).
      { id: 'u-1', role: 'TRADER', actorId: 'u-1' },
      undefined,
    );
  });

  it('honours the confirmationType for an admin', async () => {
    await controller.confirmDelivery('dn-1', { id: 'a-1', role: 'ADMIN' }, {
      confirmationType: DeliveryConfirmationType.ADMIN_OVERRIDE,
    });
    expect(service.confirmDelivery.mock.calls[0][1]).toBe(DeliveryConfirmationType.ADMIN_OVERRIDE);
  });

  it('returns the customer view from acknowledge, without the commission record', async () => {
    const res = await controller.acknowledgeDelivery('dn-1', { id: 'cust-1', role: 'CUSTOMER' }, {});
    expect(res).toEqual({ view: 'dn-1' });
    expect(JSON.stringify(res)).not.toContain('commission');
  });
});
