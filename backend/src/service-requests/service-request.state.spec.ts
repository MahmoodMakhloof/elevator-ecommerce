import { ServiceRequestStatus as S } from '@prisma/client';
import { ALLOWED_FROM, nextStatus, ServiceAction } from './service-request.state';

describe('service request state machine', () => {
  const ALL = Object.values(S);

  it.each<[ServiceAction, S, S]>([
    ['SUBMIT_RECEIPT', S.PENDING_PAYMENT, S.RECEIPT_SUBMITTED],
    ['SUBMIT_RECEIPT', S.RECEIPT_SUBMITTED, S.RECEIPT_SUBMITTED],
    ['CONFIRM_PAYMENT', S.RECEIPT_SUBMITTED, S.PAID],
    ['REJECT_RECEIPT', S.RECEIPT_SUBMITTED, S.PENDING_PAYMENT],
    ['SCHEDULE', S.PAID, S.SCHEDULED],
    ['SCHEDULE', S.SCHEDULED, S.SCHEDULED],
    ['RECORD_REPORT', S.SCHEDULED, S.INSPECTED],
    ['RECORD_REPORT', S.INSPECTED, S.INSPECTED],
    ['PUBLISH_QUOTE', S.INSPECTED, S.QUOTED],
    ['PUBLISH_QUOTE', S.QUOTED, S.QUOTED],
    ['ACCEPT_QUOTE', S.QUOTED, S.ACCEPTED],
    ['DECLINE_QUOTE', S.QUOTED, S.DECLINED],
    ['START_WORK', S.ACCEPTED, S.IN_PROGRESS],
    ['COMPLETE', S.IN_PROGRESS, S.COMPLETED],
    ['CUSTOMER_CANCEL', S.PENDING_PAYMENT, S.CANCELLED],
    ['CUSTOMER_CANCEL', S.RECEIPT_SUBMITTED, S.CANCELLED],
    ['ADMIN_CANCEL', S.ACCEPTED, S.CANCELLED],
  ])('%s from %s goes to %s', (action, from, to) => {
    expect(nextStatus(action, from)).toBe(to);
  });

  it('rejects every transition not in the allow-list', () => {
    for (const action of Object.keys(ALLOWED_FROM) as ServiceAction[]) {
      for (const from of ALL.filter((s) => !ALLOWED_FROM[action].includes(s))) {
        expect(() => nextStatus(action, from)).toThrow();
      }
    }
  });

  it('never lets anything leave a terminal state', () => {
    for (const terminal of [S.COMPLETED, S.CANCELLED, S.DECLINED]) {
      for (const action of Object.keys(ALLOWED_FROM) as ServiceAction[]) {
        expect(ALLOWED_FROM[action]).not.toContain(terminal);
      }
    }
  });

  it('only lets the customer cancel before the fee is confirmed', () => {
    expect(ALLOWED_FROM.CUSTOMER_CANCEL).toEqual([S.PENDING_PAYMENT, S.RECEIPT_SUBMITTED]);
  });
});
