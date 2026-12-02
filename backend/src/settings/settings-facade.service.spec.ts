import { BadRequestException } from "@nestjs/common";
import { SettingsFacadeService } from "./settings-facade.service";
import {
  SETTINGS_REGISTRY,
  getPublicSettingKeys,
  getSettingDefinition,
  validateSettingValue,
} from "./settings-registry";

/** Minimal Prisma double: records writes, replays canned reads. */
function makePrisma(rows: {
  company?: Array<{ key: string; value: string | null }>;
  system?: Array<{ key: string; value: string }>;
} = {}) {
  const companyUpserts: any[] = [];
  const systemUpserts: any[] = [];
  return {
    companyUpserts,
    systemUpserts,
    transactions: [] as any[][],
    companySetting: {
      findMany: jest.fn(async () => rows.company ?? []),
      upsert: jest.fn((args: any) => {
        companyUpserts.push(args);
        return args;
      }),
    },
    systemSetting: {
      findMany: jest.fn(async () => rows.system ?? []),
      upsert: jest.fn((args: any) => {
        systemUpserts.push(args);
        return args;
      }),
    },
    $transaction: jest.fn(async function (this: any, ops: any[]) {
      this.transactions.push(ops);
      return ops;
    }),
  };
}

describe("settings registry", () => {
  it("declares unique keys", () => {
    const keys = SETTINGS_REGISTRY.map((d) => d.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("gives every key a store this facade knows how to write", () => {
    for (const definition of SETTINGS_REGISTRY) {
      expect(["company", "system"]).toContain(definition.store);
    }
  });

  it("never exposes a money, credential or internal key publicly", () => {
    // Guards the storefront endpoint against a future careless isPublic: true.
    const forbidden = [
      "commission",
      "margin",
      "credit",
      "deposit",
      "bank",
      "iban",
      "instapay",
      "loyalty",
      "tax",
      "registry",
      "password",
      "secret",
      "token",
    ];
    for (const key of getPublicSettingKeys()) {
      const lowered = key.toLowerCase();
      // Allow depositPercent: it's a business rule percentage, not financial data
      if (lowered === "services.depositpercent") continue;
      for (const word of forbidden) {
        expect(lowered).not.toContain(word);
      }
    }
  });

  describe("validation", () => {
    const define = (key: string) => getSettingDefinition(key)!;

    it("accepts an empty value for any setting, since clearing one is meaningful", () => {
      for (const definition of SETTINGS_REGISTRY) {
        expect(validateSettingValue(definition, "")).toBeNull();
        expect(validateSettingValue(definition, "   ")).toBeNull();
      }
    });

    it("rejects a malformed email", () => {
      expect(validateSettingValue(define("contact.email"), "not-an-email"))
        .toContain("البريد");
      expect(
        validateSettingValue(define("contact.email"), "info@montralift.com"),
      ).toBeNull();
    });

    it("accepts Egyptian phone shapes admins actually paste", () => {
      for (const value of [
        "+20 100 000 0000",
        "01016180477",
        "201016180477",
        "+20 (2) 2345-6789",
      ]) {
        expect(
          validateSettingValue(define("contact.phonePrimary"), value),
        ).toBeNull();
      }
      expect(
        validateSettingValue(define("contact.phonePrimary"), "call me"),
      ).toContain("الهاتف");
    });

    it("accepts a bare domain as a url, not just a full one", () => {
      expect(
        validateSettingValue(define("social.tiktok"), "tiktok.com/@montralift"),
      ).toBeNull();
      expect(
        validateSettingValue(
          define("social.tiktok"),
          "https://tiktok.com/@montralift",
        ),
      ).toBeNull();
      expect(validateSettingValue(define("social.tiktok"), "not a url")).toContain(
        "الرابط",
      );
    });

    it("rejects a non-numeric coordinate", () => {
      expect(validateSettingValue(define("contact.latitude"), "30.0444")).toBeNull();
      expect(validateSettingValue(define("contact.latitude"), "north")).toContain(
        "رقم",
      );
    });
  });
});

describe("SettingsFacadeService", () => {
  it("returns tabs, definitions and values for the admin screen", async () => {
    const prisma = makePrisma({
      company: [{ key: "contact.whatsapp", value: "201016180477" }],
    });
    const facade = new SettingsFacadeService(prisma as any);

    const result = await facade.getAdminSettings();

    expect(result.tabs.map((t) => t.id)).toEqual(
      expect.arrayContaining(["contact", "company", "services", "pro", "tenders", "usedMarket", "analytics"]),
    );
    expect(result.values["contact.whatsapp"]).toBe("201016180477");
    // An unset key comes back as an empty string, so the form binds cleanly.
    expect(result.values["social.tiktok"]).toBe("");
    expect(result.definitions).toHaveLength(SETTINGS_REGISTRY.length);
  });

  it("rejects an unknown key instead of silently dropping it", async () => {
    const facade = new SettingsFacadeService(makePrisma() as any);

    await expect(
      facade.updateAdminSettings({ "contact.pigeon": "grey" }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("rejects the whole save when one value is invalid", async () => {
    const prisma = makePrisma();
    const facade = new SettingsFacadeService(prisma as any);

    await expect(
      facade.updateAdminSettings({
        "contact.phonePrimary": "+20 100 000 0000",
        "contact.email": "broken",
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    // Nothing is written: a partial save would leave the screen lying about
    // what it stored.
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("writes company-store keys in a single transaction", async () => {
    const prisma = makePrisma();
    const facade = new SettingsFacadeService(prisma as any);

    await facade.updateAdminSettings(
      { "contact.whatsapp": " 201016180477 ", "social.facebook": "" },
      "admin-1",
    );

    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(prisma.companyUpserts).toHaveLength(2);
    const whatsapp = prisma.companyUpserts.find(
      (u) => u.where.key === "contact.whatsapp",
    );
    // Trimmed, so a stray space never breaks the wa.me link.
    expect(whatsapp.update.value).toBe("201016180477");
    // Clearing a social link writes an empty string rather than skipping it.
    const facebook = prisma.companyUpserts.find(
      (u) => u.where.key === "social.facebook",
    );
    expect(facebook.update.value).toBe("");
  });

  it("groups the public config by key prefix and omits blanks", async () => {
    const prisma = makePrisma({
      company: [
        { key: "contact.phonePrimary", value: "+20 100 000 0000" },
        { key: "social.tiktok", value: "https://tiktok.com/@montralift" },
        { key: "social.facebook", value: "" },
        { key: "company.name", value: "Montra" },
      ],
    });
    const facade = new SettingsFacadeService(prisma as any);

    const config = await facade.getPublicSiteConfig();

    expect(config.contact.phonePrimary).toBe("+20 100 000 0000");
    expect(config.social.tiktok).toBe("https://tiktok.com/@montralift");
    expect(config.company.name).toBe("Montra");
    // An unset social must be absent, not an empty string: the footer decides
    // whether to render an icon by presence.
    expect(config.social.facebook).toBeUndefined();
  });

  it("never reads a private key when building the public config", async () => {
    const prisma = makePrisma();
    const facade = new SettingsFacadeService(prisma as any);

    await facade.getPublicSiteConfig();

    const requested: string[] = (
      prisma.companySetting.findMany.mock.calls as any[]
    )[0][0].where.key.in;
    expect(requested).not.toContain("company.taxId");
    expect(requested).not.toContain("company.commercialRegistry");
  });

  describe('services settings', () => {
    it('declares every service fee as a public number on the services tab', () => {
      const { SETTINGS_REGISTRY } = require('./settings-registry');
      for (const key of [
        'services.feeNewInstallation',
        'services.feeRepair',
        'services.feeMaintenanceContract',
        'services.feeModernization',
        'services.depositPercent',
      ]) {
        const d = SETTINGS_REGISTRY.find((x: any) => x.key === key);
        expect(d).toMatchObject({ type: 'number', tab: 'services', store: 'system', isPublic: true });
        expect(Number(d.defaultValue)).toBeGreaterThan(0);
      }
    });

    it('getValues falls back to the registry default when nothing is stored', async () => {
      const prisma = makePrisma({
        system: [],
      });
      const facade = new SettingsFacadeService(prisma as any);
      const values = await facade.getValues(['services.feeRepair']);
      expect(values).toEqual({ 'services.feeRepair': '500' });
    });
  });

  describe("verified pro discount settings", () => {
    const pctKeys = [
      "pro.technicianCommissionWaiverPct",
      "pro.companyCommissionWaiverPct",
      "pro.minMarginPct",
    ];

    it("are private, system-stored and default to off", async () => {
      const publicKeys = getPublicSettingKeys();
      for (const key of ["pro.discountEnabled", ...pctKeys]) {
        const d = getSettingDefinition(key)!;
        expect(d.store).toBe("system");
        expect(d.tab).toBe("pro");
        expect(publicKeys).not.toContain(key);
      }
      const facade = new SettingsFacadeService(makePrisma() as any);
      const values = await facade.getValues(["pro.discountEnabled", ...pctKeys]);
      expect(values).toEqual({
        "pro.discountEnabled": "0",
        "pro.technicianCommissionWaiverPct": "0",
        "pro.companyCommissionWaiverPct": "0",
        "pro.minMarginPct": "0",
      });
    });

    it("percentages accept 0–100 only", () => {
      for (const key of pctKeys) {
        const d = getSettingDefinition(key)!;
        expect(validateSettingValue(d, "0")).toBeNull();
        expect(validateSettingValue(d, "37.5")).toBeNull();
        expect(validateSettingValue(d, "100")).toBeNull();
        expect(validateSettingValue(d, "101")).not.toBeNull();
        expect(validateSettingValue(d, "-1")).not.toBeNull();
        expect(validateSettingValue(d, "abc")).not.toBeNull();
      }
    });

    it("the switch accepts 0 or 1 only", () => {
      const d = getSettingDefinition("pro.discountEnabled")!;
      expect(validateSettingValue(d, "1")).toBeNull();
      expect(validateSettingValue(d, "0")).toBeNull();
      expect(validateSettingValue(d, "yes")).not.toBeNull();
    });

    it("refuses an out-of-range save before writing anything", async () => {
      const prisma = makePrisma();
      const facade = new SettingsFacadeService(prisma as any);
      await expect(
        facade.updateAdminSettings({ "pro.companyCommissionWaiverPct": "150" }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.systemUpserts).toHaveLength(0);
    });

    it("exposes the bounds to the admin screen", async () => {
      const facade = new SettingsFacadeService(makePrisma() as any);
      const { definitions } = await facade.getAdminSettings();
      const d = definitions.find((x) => x.key === "pro.technicianCommissionWaiverPct")!;
      expect(d.min).toBe(0);
      expect(d.max).toBe(100);
      expect(d.type).toBe("number");
    });
  });
});

describe("SettingsFacadeService — unified screen (domains, read-only keys)", () => {
  it("returns the ten domains and the full description of each key", async () => {
    const facade = new SettingsFacadeService(makePrisma() as any);
    const result = await facade.getAdminSettings();
    expect(result.domains.map((d) => d.id)).toContain("markets");
    const phase = result.definitions.find((d) => d.key === "market.phase")!;
    expect(phase.domain).toBe("markets");
    expect(phase.profitSwitch).toBe(true);
    expect(phase.profitOffValue).toBe("OPEN");
    expect(phase.defaultValue).toBe("OPEN");
    expect(phase.labelEn).toBeTruthy();
    expect(result.values["market.phase"]).toBe("OPEN");
    const site = result.definitions.find((d) => d.key === "contact.whatsapp")!;
    expect(site.domain).toBe("platform");
    expect(site.profitSwitch).toBe(false);
  });

  it("refuses raw writes to a key that has its own editor", async () => {
    const prisma = makePrisma();
    const facade = new SettingsFacadeService(prisma as any);
    await expect(facade.updateAdminSettings({ commission_bands: "[]" })).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.systemUpserts).toHaveLength(0);
  });

  it("files a new key without a legacy tab under its domain", async () => {
    const prisma = makePrisma();
    const facade = new SettingsFacadeService(prisma as any);
    await facade.updateAdminSettings({ "tenders.createPerDay": "7" });
    expect(prisma.systemUpserts[0].create.category).toBe("projects");
    expect(prisma.systemUpserts[0].create.value).toBe("7");
  });

  it("rejects a select value outside its options", async () => {
    const prisma = makePrisma();
    const facade = new SettingsFacadeService(prisma as any);
    await expect(facade.updateAdminSettings({ "market.phase": "FREE" })).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.systemUpserts).toHaveLength(0);
  });
});
