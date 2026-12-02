import { DEAL_MAX_ASKS, dealAnswerProblem, dealAskDue, dealKpis, hiredProvider, keptPrice, nextAskAt } from './deal-policy';

const NOW = new Date('2026-12-15T10:00:00Z');

describe('service deal confirmation', () => {
  it('validates answers against the providers the customer contacted', () => {
    expect(dealAnswerProblem({ answer: 'BOUGHT' }, ['p1'])).toBe('ANSWER');
    expect(dealAnswerProblem({ answer: 'HIRED' }, ['p1'])).toBeNull(); // the only one contacted
    expect(dealAnswerProblem({ answer: 'HIRED' }, ['p1', 'p2'])).toBe('PROVIDER_REQUIRED');
    expect(dealAnswerProblem({ answer: 'HIRED', providerId: 'p3' }, ['p1', 'p2'])).toBe('PROVIDER_NOT_CONTACTED');
    expect(dealAnswerProblem({ answer: 'HIRED', providerId: 'p2', price: 500 }, ['p1', 'p2'])).toBeNull();
    expect(dealAnswerProblem({ answer: 'HIRED_ELSEWHERE', price: -5 }, [])).toBe('PRICE');
    expect(dealAnswerProblem({ answer: 'NO_DEAL' }, [])).toBeNull();
    expect(hiredProvider({ answer: 'HIRED' }, ['p1'])).toBe('p1');
    expect(hiredProvider({ answer: 'HIRED_ELSEWHERE', providerId: 'p1' }, ['p1'])).toBeNull();
    expect(keptPrice('NO_DEAL', 300)).toBeNull();
    expect(keptPrice('HIRED', 300)).toBe(300);
  });

  it('asks again after NOT_YET, at most DEAL_MAX_ASKS times', () => {
    expect(nextAskAt('NOT_YET', 1, NOW)?.toISOString()).toBe('2026-12-18T10:00:00.000Z');
    expect(nextAskAt('NOT_YET', DEAL_MAX_ASKS, NOW)).toBeNull();
    expect(nextAskAt('HIRED', 1, NOW)).toBeNull();
    expect(dealAskDue({ answer: null, nextAskAt: NOW, asks: 0 }, NOW)).toBe(true);
    expect(dealAskDue({ answer: 'NOT_YET', nextAskAt: new Date(NOW.getTime() + 1000), asks: 1 }, NOW)).toBe(false);
    expect(dealAskDue({ answer: 'HIRED', nextAskAt: NOW, asks: 1 }, NOW)).toBe(false);
    expect(dealAskDue({ answer: null, nextAskAt: NOW, asks: DEAL_MAX_ASKS }, NOW)).toBe(false);
  });

  it('KPIs: answer rate, hired-here rate, median price per currency', () => {
    const k = dealKpis([
      { answer: 'HIRED', asks: 1, price: 100, currency: 'EGP' },
      { answer: 'HIRED', asks: 1, price: 300, currency: 'EGP' },
      { answer: 'HIRED_ELSEWHERE', asks: 1, price: 50, currency: 'EGP' },
      { answer: 'NO_DEAL', asks: 2, price: null, currency: 'EGP' },
      { answer: null, asks: 1, price: null, currency: null },
      { answer: null, asks: 0, price: null, currency: null },
    ]);
    expect(k.asked).toBe(5);
    expect(k.answered).toBe(4);
    expect(k.answerRate).toBe(80);
    expect(k.byAnswer).toEqual({ HIRED: 2, HIRED_ELSEWHERE: 1, NOT_YET: 0, NO_DEAL: 1 });
    expect(k.hiredHereRate).toBe(50);
    expect(k.medianPrice).toEqual([{ currency: 'EGP', median: 200, count: 2, total: 400 }]);
  });
});
