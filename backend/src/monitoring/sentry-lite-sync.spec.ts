import { readFileSync } from 'fs';
import { join } from 'path';

/**
 * The reporter core is copied into each web app and the mobile core package
 * (separate builds cannot import backend code). This keeps the copies honest:
 * a fix to scrubbing or the envelope must land in all of them.
 */
describe('sentry-lite core copies', () => {
  const repo = join(__dirname, '..', '..', '..');
  const START = '// <sentry-lite-core>';
  const END = '// </sentry-lite-core>';
  const core = (rel: string) => {
    const s = readFileSync(join(repo, rel), 'utf8');
    const a = s.indexOf(START);
    const b = s.indexOf(END);
    expect(a).toBeGreaterThanOrEqual(0);
    expect(b).toBeGreaterThan(a);
    return s.slice(a, b);
  };

  const reference = core('backend/src/monitoring/sentry-lite.ts');

  it.each([
    'frontend-client/lib/monitoring.ts',
    'frontend-trader/lib/monitoring.ts',
    'frontend-admin/lib/monitoring.ts',
    'mobile/packages/core/src/monitoring.ts',
  ])('%s carries the same core as the backend', (rel) => {
    expect(core(rel) === reference).toBe(true);
  });
});
