import { otherServiceProblem } from './other-service';

describe('«other» service on a job', () => {
  it('requires a short description with the «other» category', () => {
    expect(otherServiceProblem('other', undefined)).toBe('OTHER_SERVICE_REQUIRED');
    expect(otherServiceProblem('other', ' x ')).toBe('OTHER_SERVICE_REQUIRED');
    expect(otherServiceProblem('other', 'عزل البئر')).toBeNull();
  });

  it('is ignored for every other category (scaffolding, civil works, installation…)', () => {
    expect(otherServiceProblem('scaffolding', undefined)).toBeNull();
    expect(otherServiceProblem('civil-works', '')).toBeNull();
    expect(otherServiceProblem('installation', null)).toBeNull();
  });
});
