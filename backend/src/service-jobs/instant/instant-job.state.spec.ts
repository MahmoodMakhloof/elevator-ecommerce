import { ALLOWED_FROM, INSTANT_STATES, InstantAction, TERMINAL_STATES, assertTransition, customerStage, nextState } from './instant-job.state';

describe('instant job state machine', () => {
  it('the happy path walks DISPATCHING → … → PAID', () => {
    let s: string = 'DISPATCHING';
    for (const [action, to] of [
      ['ACCEPT', 'ACCEPTED'],
      ['EN_ROUTE', 'EN_ROUTE'],
      ['CONFIRM_ARRIVAL', 'ARRIVED'],
      ['REPORT', 'REPORTED'],
      ['CONFIRM_PAYMENT', 'PAID'],
    ] as Array<[InstantAction, string]>) {
      s = assertTransition(s, action);
      expect(s).toBe(to);
    }
  });

  it('a report can be revised while REPORTED, and the customer may confirm arrival without an en-route step', () => {
    expect(nextState('REPORTED', 'REPORT')).toBe('REPORTED');
    expect(nextState('ACCEPTED', 'CONFIRM_ARRIVAL')).toBe('ARRIVED');
  });

  it('the technician cancelling before arrival sends the job back to DISPATCHING; after arrival he cannot', () => {
    expect(nextState('ACCEPTED', 'PROVIDER_CANCEL')).toBe('DISPATCHING');
    expect(nextState('EN_ROUTE', 'PROVIDER_CANCEL')).toBe('DISPATCHING');
    expect(nextState('ARRIVED', 'PROVIDER_CANCEL')).toBeNull();
    expect(nextState('REPORTED', 'PROVIDER_CANCEL')).toBeNull();
  });

  it('refuses illegal moves with 409 INSTANT_ILLEGAL_STATE', () => {
    for (const [from, action] of [
      ['DISPATCHING', 'EN_ROUTE'],
      ['DISPATCHING', 'CONFIRM_PAYMENT'],
      ['ACCEPTED', 'ACCEPT'],
      ['ARRIVED', 'CONFIRM_PAYMENT'],
      ['ARRIVED', 'CANCEL'],
      ['PAID', 'REPORT'],
      ['PAID', 'CANCEL'],
      ['FELL_BACK', 'ACCEPT'],
      ['EXPIRED', 'ACCEPT'],
      ['CANCELLED', 'ACCEPT'],
      ['SETTLED', 'DISPUTE'],
    ] as Array<[string, InstantAction]>) {
      expect(() => assertTransition(from, action)).toThrow(expect.objectContaining({ response: expect.objectContaining({ code: 'INSTANT_ILLEGAL_STATE' }) }));
    }
  });

  it('only DISPATCHING can fall back or expire', () => {
    expect(nextState('DISPATCHING', 'FALL_BACK')).toBe('FELL_BACK');
    expect(nextState('DISPATCHING', 'EXPIRE')).toBe('EXPIRED');
    expect(nextState('ACCEPTED', 'FALL_BACK')).toBeNull();
    expect(nextState('ACCEPTED', 'EXPIRE')).toBeNull();
  });

  it('customer cancel stops at arrival; admin cancel reaches REPORTED and DISPUTED but never a finished job', () => {
    expect(nextState('EN_ROUTE', 'CANCEL')).toBe('CANCELLED');
    expect(nextState('ARRIVED', 'CANCEL')).toBeNull();
    expect(nextState('REPORTED', 'ADMIN_CANCEL')).toBe('CANCELLED');
    expect(nextState('DISPUTED', 'ADMIN_CANCEL')).toBe('CANCELLED');
    expect(nextState('PAID', 'ADMIN_CANCEL')).toBeNull();
    expect(nextState('CANCELLED', 'ADMIN_CANCEL')).toBeNull();
  });

  it('reassign only while the technician has not arrived', () => {
    expect(nextState('ACCEPTED', 'REASSIGN')).toBe('DISPATCHING');
    expect(nextState('ARRIVED', 'REASSIGN')).toBeNull();
  });

  it('terminal states allow nothing', () => {
    for (const s of TERMINAL_STATES) for (const a of Object.keys(ALLOWED_FROM) as InstantAction[]) expect(nextState(s, a)).toBeNull();
  });

  it('every allowed-from state is a known state, and PAID is "completed" for the customer while SETTLED hides behind it', () => {
    for (const from of Object.values(ALLOWED_FROM).flat()) expect(INSTANT_STATES).toContain(from);
    expect(customerStage('SETTLED')).toBe('PAID');
    expect(customerStage('REPORTED')).toBe('REPORTED');
  });
});
