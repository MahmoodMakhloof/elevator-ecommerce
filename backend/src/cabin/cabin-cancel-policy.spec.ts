import { cabinRemainingAmount, canCustomerCancel, customerCancelProblem } from './cabin-cancel-policy';
import { toCustomerCabinOrderView } from './cabin-orders.service';

describe('cabin customer cancel policy', () => {
  const open = { status: 'PENDING', depositStatus: 'PENDING', manufacturerId: null, assignmentState: 'NOT_STARTED' };

  it('allows cancelling until a factory accepts', () => {
    expect(canCustomerCancel(open)).toBe(true);
    expect(canCustomerCancel({ ...open, depositStatus: 'CONFIRMED', assignmentState: 'OFFERING' })).toBe(true);
    expect(customerCancelProblem({ ...open, manufacturerId: 'f1', assignmentState: 'ASSIGNED' })).toBe('ACCEPTED');
    expect(customerCancelProblem({ ...open, status: 'CONFIRMED', manufacturerId: 'f1' })).toBe('ACCEPTED');
  });

  it('not while a receipt is under review, nor once closed', () => {
    expect(customerCancelProblem({ ...open, depositStatus: 'RECEIPT_SUBMITTED' })).toBe('RECEIPT_UNDER_REVIEW');
    expect(customerCancelProblem({ ...open, status: 'CANCELLED' })).toBe('CLOSED');
    expect(customerCancelProblem({ ...open, status: 'DELIVERED' })).toBe('CLOSED');
  });

  it('the remaining 60% is total minus the deposit', () => {
    expect(cabinRemainingAmount({ total: 100000, depositAmount: 40000 })).toBe(60000);
    expect(cabinRemainingAmount({ total: 1000, depositAmount: 1200 })).toBe(0);
    expect(cabinRemainingAmount({ total: { toString: () => '50000.5' }, depositAmount: { toString: () => '20000' } })).toBe(30000.5);
    expect(cabinRemainingAmount({})).toBeNull();
  });

  it('the customer view carries remainingAmount and canCancel, never the factory', () => {
    const view = toCustomerCabinOrderView({
      id: 'c1', status: 'PENDING', depositStatus: 'PENDING', manufacturerId: null, assignmentState: 'NOT_STARTED',
      total: 50000, depositAmount: 20000, configSnapshot: {}, user: null,
    });
    expect(view.remainingAmount).toBe(30000);
    expect(view.canCancel).toBe(true);
    // A second pass (the controller re-applies the view) keeps the answer.
    expect(toCustomerCabinOrderView(view).canCancel).toBe(true);
    const taken = toCustomerCabinOrderView({ ...view, canCancel: undefined, manufacturerId: 'f1', assignmentState: 'ASSIGNED', status: 'CONFIRMED' } as any);
    expect(taken.manufacturerId).toBeUndefined();
  });
});
