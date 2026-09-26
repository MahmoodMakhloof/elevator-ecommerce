import { getOrderDepositPolicy, MAX_ORDER_DEPOSIT_PERCENT } from "./platform-settings.util";

/**
 * The only payment policy left once COD is gone: may a customer pay a deposit,
 * and how much. settleDeposit reads depositPercent >= 1 as "paid in full", so
 * a partial deposit must never reach 1 whatever an admin typed.
 */
describe("getOrderDepositPolicy", () => {
  const prismaWith = (rows: Array<{ key: string; value: string }>) =>
    ({ systemSetting: { findMany: jest.fn().mockResolvedValue(rows) } }) as any;

  it("defaults to deposits on at 25%", async () => {
    expect(await getOrderDepositPolicy(prismaWith([]))).toEqual({
      enabled: true,
      percent: 0.25,
      configuredPercent: 0.25,
    });
  });

  it("is disabled when the switch is off, whatever the percent", async () => {
    const policy = await getOrderDepositPolicy(
      prismaWith([
        { key: "order_deposit_enabled", value: "0" },
        { key: "order_deposit_percent", value: "0.3" },
      ]),
    );
    expect(policy).toEqual({ enabled: false, percent: 0, configuredPercent: 0.3 });
  });

  it.each(["0", "-0.2", "abc"])("treats a percent of %s as disabled, never a 0-amount hold", async (value) => {
    const policy = await getOrderDepositPolicy(prismaWith([{ key: "order_deposit_percent", value }]));
    if (value === "abc") {
      // Unparseable falls back to the 25% default.
      expect(policy.enabled).toBe(true);
      expect(policy.percent).toBe(0.25);
    } else {
      expect(policy.enabled).toBe(false);
      expect(policy.percent).toBe(0);
    }
  });

  it.each(["1", "1.5"])("clamps a misconfigured percent of %s below 1", async (value) => {
    const policy = await getOrderDepositPolicy(prismaWith([{ key: "order_deposit_percent", value }]));
    expect(policy.enabled).toBe(true);
    expect(policy.percent).toBe(MAX_ORDER_DEPOSIT_PERCENT);
    expect(policy.configuredPercent).toBe(Number(value));
  });
});
