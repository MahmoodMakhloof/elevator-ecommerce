import { deriveOrderStatus } from './order-status.util';

/**
 * The parent order's status is derived from its sub-orders. It had no branch
 * for DELIVERY_FAILED, so an order whose only sub-order failed delivery kept
 * showing the customer "Shipped" — and a failure next to an in-transit
 * sub-order dragged the order BACK from SHIPPED to PROCESSING.
 */
describe('deriveOrderStatus', () => {
  const derive = (
    subOrderStatuses: string[],
    { current = 'SHIPPED', hasUnassignedItems = false } = {},
  ) => deriveOrderStatus({ current: current as any, subOrderStatuses, hasUnassignedItems });

  describe('delivery failure (the reported bug)', () => {
    it('a single failed sub-order makes the order DELIVERY_FAILED, not SHIPPED', () => {
      expect(derive(['DELIVERY_FAILED'])).toBe('DELIVERY_FAILED');
    });

    it('delivered + failed with nothing still moving is DELIVERY_FAILED — the customer needs to act', () => {
      expect(derive(['DELIVERED', 'DELIVERY_FAILED'])).toBe('DELIVERY_FAILED');
    });

    it('a failure next to an in-transit sub-order stays SHIPPED instead of regressing to PROCESSING', () => {
      expect(derive(['SHIPPED', 'DELIVERY_FAILED'])).toBe('SHIPPED');
    });

    it('a failure while another sub-order is still being prepared is PROCESSING', () => {
      expect(derive(['ASSIGNED', 'DELIVERY_FAILED'])).toBe('PROCESSING');
    });

    it('cancelled/rejected sub-orders are ignored when deciding', () => {
      expect(derive(['DELIVERY_FAILED', 'CANCELLED'])).toBe('DELIVERY_FAILED');
    });
  });

  describe('existing behaviour is preserved', () => {
    it('all delivered → DELIVERED', () => {
      expect(derive(['DELIVERED', 'DELIVERED'])).toBe('DELIVERED');
    });

    it('all shipped or delivered → SHIPPED', () => {
      expect(derive(['SHIPPED', 'DELIVERED'])).toBe('SHIPPED');
    });

    it('any assigned work → PROCESSING', () => {
      expect(derive(['ASSIGNED', 'CONFIRMED'], { current: 'CONFIRMED' })).toBe('PROCESSING');
    });

    it('a rescheduled sub-order counts as work in progress', () => {
      expect(derive(['RE_SCHEDULED'], { current: 'DELIVERY_FAILED' })).toBe('PROCESSING');
    });

    it('only confirmed sub-orders → CONFIRMED', () => {
      expect(derive(['CONFIRMED'], { current: 'PENDING' })).toBe('CONFIRMED');
    });

    it('pending sub-orders keep the order CONFIRMED (awaiting payment)', () => {
      expect(derive(['PENDING'], { current: 'PENDING' })).toBe('CONFIRMED');
    });

    it('everything rejected but items can be reassigned → CONFIRMED', () => {
      expect(
        derive(['REJECTED'], { current: 'PROCESSING', hasUnassignedItems: true }),
      ).toBe('CONFIRMED');
    });

    it('everything rejected/cancelled with nothing left to reassign → CANCELLED', () => {
      expect(derive(['CANCELLED'], { current: 'PROCESSING' })).toBe('CANCELLED');
    });

    it('no sub-orders leaves the current status untouched', () => {
      expect(derive([], { current: 'PENDING' })).toBe('PENDING');
    });
  });
});
