import * as fs from 'fs';
import * as path from 'path';

/**
 * Guard for docs/MONEY.md: commission_ledger_entries has ONE writer
 * (trader-dues-ledger.ts), and trader_profiles.commissionBalance moves only
 * with it. Any new money path must call appendTraderLedgerEntries with an
 * idempotency key instead of writing rows or the cache itself.
 */
const SRC = path.resolve(__dirname, '..');
const WRITER = path.join(SRC, 'commissions', 'trader-dues-ledger.ts');

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...sourceFiles(full));
    else if (/\.ts$/.test(entry.name) && !/\.spec\.ts$/.test(entry.name)) out.push(full);
  }
  return out;
}

describe('trader dues ledger — single writer', () => {
  const files = sourceFiles(SRC).filter((f) => f !== WRITER);

  it('no other source file creates ledger rows', () => {
    const offenders = files.filter((f) =>
      /commissionLedgerEntry\s*\.\s*(create|createMany|update|updateMany|upsert)\s*\(/.test(fs.readFileSync(f, 'utf8')),
    );
    expect(offenders.map((f) => path.relative(SRC, f))).toEqual([]);
  });

  it('no other source file moves the cached commissionBalance', () => {
    const offenders = files.filter((f) =>
      /commissionBalance\s*:\s*\{\s*(increment|decrement|set)\b/.test(fs.readFileSync(f, 'utf8')),
    );
    expect(offenders.map((f) => path.relative(SRC, f))).toEqual([]);
  });

  it('no other source file reads the commission settings or a per-trader rate for pricing', () => {
    const allowed = new Set(
      ['pricing-engine/commission-policy.ts', 'pricing-engine/pricing-engine.service.ts', 'admin/admin.service.ts', 'settings/settings-registry.ts'].map(
        (p) => path.join(SRC, p),
      ),
    );
    const offenders = files.filter(
      (f) => !allowed.has(f) && /["'](commission_rate|commission_max_cap_egp)["']/.test(fs.readFileSync(f, 'utf8')),
    );
    expect(offenders.map((f) => path.relative(SRC, f))).toEqual([]);
  });
});
