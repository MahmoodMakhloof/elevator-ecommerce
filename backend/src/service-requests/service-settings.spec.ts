import { readServicesConfig } from './service-settings';

function facade(values: Record<string, string>) {
  return {
    getValues: jest.fn(async (keys: string[]) =>
      Object.fromEntries(keys.map((k) => [k, values[k] ?? ''])),
    ),
  } as any;
}

describe('readServicesConfig', () => {
  it('uses the stored values when they are valid non-negative numbers', async () => {
    const config = await readServicesConfig(
      facade({
        'services.feeNewInstallation': '1500',
        'services.feeRepair': '650',
        'services.feeMaintenanceContract': '750',
        'services.feeModernization': '1000',
        'services.depositPercent': '25',
        'services.emergencyPhone': '',
        'contact.phonePrimary': '',
      }),
    );
    expect(config.fees.REPAIR).toBe(650);
    expect(config.depositPercent).toBe(25);
  });

  it('a blank depositPercent falls back to the registry default (30%) instead of coercing to 0', async () => {
    const config = await readServicesConfig(facade({ 'services.depositPercent': '' }));
    expect(config.depositPercent).toBe(30);
  });

  it('a whitespace-only depositPercent also falls back to the default', async () => {
    const config = await readServicesConfig(facade({ 'services.depositPercent': '   ' }));
    expect(config.depositPercent).toBe(30);
  });

  it('garbage depositPercent falls back to the default', async () => {
    const config = await readServicesConfig(facade({ 'services.depositPercent': 'not-a-number' }));
    expect(config.depositPercent).toBe(30);
  });

  it('a negative depositPercent falls back to the default', async () => {
    const config = await readServicesConfig(facade({ 'services.depositPercent': '-10' }));
    expect(config.depositPercent).toBe(30);
  });

  it('a valid depositPercent above 100 is clamped to 100', async () => {
    const config = await readServicesConfig(facade({ 'services.depositPercent': '150' }));
    expect(config.depositPercent).toBe(100);
  });

  it('a valid depositPercent is used as-is', async () => {
    const config = await readServicesConfig(facade({ 'services.depositPercent': '42' }));
    expect(config.depositPercent).toBe(42);
  });

  // --- fees: each fallback must be that fee's OWN registry default, not a
  // hardcoded 0 — an admin clearing "سعر معاينة إصلاح عطل" must restore the
  // 500 EGP default, not zero out the fee (which would then let acceptQuote
  // treat the inspection as free and strand the request in PENDING_PAYMENT
  // awaiting a receipt for zero, or let resolveFee/minFees/listPublic quote
  // 0 EGP to every customer for that governorate/type).

  it('a blank feeRepair falls back to its registry default (500), not 0', async () => {
    const config = await readServicesConfig(facade({ 'services.feeRepair': '' }));
    expect(config.fees.REPAIR).toBe(500);
  });

  it('a whitespace-only feeRepair falls back to 500, not 0', async () => {
    const config = await readServicesConfig(facade({ 'services.feeRepair': '   ' }));
    expect(config.fees.REPAIR).toBe(500);
  });

  it('a garbage feeRepair value falls back to 500, not 0', async () => {
    const config = await readServicesConfig(facade({ 'services.feeRepair': 'abc' }));
    expect(config.fees.REPAIR).toBe(500);
  });

  it('a negative feeRepair value falls back to 500, not 0', async () => {
    const config = await readServicesConfig(facade({ 'services.feeRepair': '-500' }));
    expect(config.fees.REPAIR).toBe(500);
  });

  it('a real stored feeRepair value still wins over the default', async () => {
    const config = await readServicesConfig(facade({ 'services.feeRepair': '650' }));
    expect(config.fees.REPAIR).toBe(650);
  });

  it('each fee type falls back to its own distinct registry default when blank', async () => {
    const config = await readServicesConfig(facade({}));
    expect(config.fees.NEW_INSTALLATION).toBe(1500);
    expect(config.fees.REPAIR).toBe(500);
    expect(config.fees.MAINTENANCE_CONTRACT).toBe(750);
    expect(config.fees.MODERNIZATION).toBe(1000);
  });
});
