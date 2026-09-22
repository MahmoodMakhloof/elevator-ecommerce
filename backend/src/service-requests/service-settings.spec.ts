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

  it('a blank depositPercent falls back to the 30% default instead of coercing to 0', async () => {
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

  it('a whitespace-only fee falls back to 0 (the fee fallback), not NaN or negative', async () => {
    const config = await readServicesConfig(facade({ 'services.feeNewInstallation': '   ' }));
    expect(config.fees.NEW_INSTALLATION).toBe(0);
  });

  it('a garbage fee value falls back to 0', async () => {
    const config = await readServicesConfig(facade({ 'services.feeRepair': 'abc' }));
    expect(config.fees.REPAIR).toBe(0);
  });

  it('a negative fee value falls back to 0', async () => {
    const config = await readServicesConfig(facade({ 'services.feeRepair': '-500' }));
    expect(config.fees.REPAIR).toBe(0);
  });

  it('a valid fee value is used as-is', async () => {
    const config = await readServicesConfig(facade({ 'services.feeRepair': '650' }));
    expect(config.fees.REPAIR).toBe(650);
  });
});
