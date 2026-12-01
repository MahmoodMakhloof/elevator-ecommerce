import { PaymentOptionsService } from "./payment-options.service";

describe("PaymentOptionsService", () => {
  const bank = {
    bankName: "بنك مصر",
    accountName: "Montra Lift",
    accountNumber: "1234567890",
    iban: "",
    instapay: "montra@instapay",
    instapayLink: "https://ipn.eg/S/montra/instapay/AbC123",
    notes: "",
  };

  const serviceWith = (numeric: Array<{ key: string; value: string }>, bankRow: unknown) => {
    const prisma = {
      systemSetting: {
        findMany: jest.fn().mockResolvedValue(numeric),
        findUnique: jest
          .fn()
          .mockResolvedValue(bankRow === null ? null : { key: "platform_bank_details", value: JSON.stringify(bankRow) }),
      },
    } as any;
    return new PaymentOptionsService(prisma);
  };

  it("reports deposit on with the percent and the bank incl. the InstaPay link", async () => {
    const options = await serviceWith([], bank).getPaymentOptions();
    expect(options).toEqual({
      depositEnabled: true,
      depositPercent: 0.25,
      bank: { ...bank, isConfigured: true },
      walletEnabled: true,
      methods: ["BANK_TRANSFER"],
    });
  });

  it("reports FULL only when deposits are switched off", async () => {
    const options = await serviceWith([{ key: "order_deposit_enabled", value: "0" }], bank).getPaymentOptions();
    expect(options.depositEnabled).toBe(false);
    expect(options.depositPercent).toBe(0);
  });

  it("returns bank null while no admin has configured the account", async () => {
    const options = await serviceWith([], null).getPaymentOptions();
    expect(options.bank).toBeNull();
  });

  it("never serves a tampered InstaPay link", async () => {
    const options = await serviceWith([], { ...bank, instapayLink: "javascript:alert(1)" }).getPaymentOptions();
    expect(options.bank?.instapayLink).toBe("");
  });
});
