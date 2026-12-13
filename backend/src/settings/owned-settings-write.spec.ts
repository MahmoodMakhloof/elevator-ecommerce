import { ConflictException, BadRequestException } from "@nestjs/common";
import { guardOwnedSettingsWrite, readOwnedSettingsVersion } from "./settings-write-guard";
import { registerSettingsCacheReset, resetSettingsCaches } from "./settings-cache-registry";
import { readMarketSettingsForAdmin, writeMarketSettings } from "../open-market/market-settings";
import { writeProviderSettings } from "../providers/providers.common";

const T1 = new Date("2026-12-01T10:00:00.000Z");
const T2 = new Date("2026-12-01T10:05:00.000Z");

function fakePrisma(rows: Array<{ key: string; value: string; updatedAt: Date }>) {
  return {
    systemSetting: {
      findMany: jest.fn(async (args: any) => {
        const keys: string[] = args.where.key.in;
        return rows.filter((r) => keys.includes(r.key));
      }),
      upsert: jest.fn(async ({ where, update, create }: any) => {
        const i = rows.findIndex((r) => r.key === where.key);
        if (i >= 0) rows[i] = { ...rows[i], value: update.value, updatedAt: T2 };
        else rows.push({ key: where.key, value: create.value, updatedAt: T2 });
      }),
    },
  } as any;
}

describe("owned settings editors (market / services)", () => {
  it("version is the newest updatedAt, null with no rows", async () => {
    const p = fakePrisma([
      { key: "market.phase", value: "OPEN", updatedAt: T1 },
      { key: "market.rescueHours", value: "6", updatedAt: T2 },
    ]);
    expect(await readOwnedSettingsVersion(p, ["market.phase", "market.rescueHours"])).toBe(T2.toISOString());
    expect(await readOwnedSettingsVersion(fakePrisma([]), ["market.phase"])).toBeNull();
  });

  it("guard refuses a stale version with SETTINGS_STALE and accepts a fresh or missing one", async () => {
    const p = fakePrisma([{ key: "market.phase", value: "OPEN", updatedAt: T2 }]);
    const planned = [{ key: "market.phase", value: "QUOTA" }];
    await expect(guardOwnedSettingsWrite(p, planned, T1.toISOString(), "t")).rejects.toBeInstanceOf(ConflictException);
    await expect(guardOwnedSettingsWrite(p, planned, T1.toISOString(), "t")).rejects.toMatchObject({
      response: { code: "SETTINGS_STALE", keys: ["market.phase"] },
    });
    await expect(guardOwnedSettingsWrite(p, planned, T2.toISOString(), "t")).resolves.toBeUndefined();
    await expect(guardOwnedSettingsWrite(p, planned, undefined, "t")).resolves.toBeUndefined();
  });

  it("guard validates through the registry", async () => {
    await expect(
      guardOwnedSettingsWrite(fakePrisma([]), [{ key: "market.rescueHours", value: "999" }], undefined, "t"),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("market write is refused when stale and does not write; fresh write returns the new version", async () => {
    const rows = [
      { key: "market.phase", value: "OPEN", updatedAt: T2 },
      { key: "market.subscriptionPrices", value: '{"EG":500}', updatedAt: T2 },
    ];
    const p = fakePrisma(rows);
    await expect(writeMarketSettings(p, { phase: "QUOTA", expectedVersion: T1.toISOString() }, "a")).rejects.toBeInstanceOf(ConflictException);
    expect(p.systemSetting.upsert).not.toHaveBeenCalled();
    // The date is not set and there is no data: opening needs the typed confirmation.
    await expect(writeMarketSettings(p, { phase: "QUOTA", expectedVersion: T2.toISOString() }, "a")).rejects.toMatchObject({
      response: { code: "MONETIZATION_CONFIRMATION_REQUIRED" },
    });
    expect(p.systemSetting.upsert).not.toHaveBeenCalled();
    const out = await writeMarketSettings(p, { phase: "QUOTA", expectedVersion: T2.toISOString(), confirmOpen: ["market.phase:QUOTA"] }, "a");
    expect(out.phase).toBe("QUOTA");
    expect(out.version).toBe(T2.toISOString());
    expect((await readMarketSettingsForAdmin(p)).phase).toBe("QUOTA");
  });

  it("services write is refused when stale", async () => {
    const p = fakePrisma([{ key: "providers.phase", value: "OPEN", updatedAt: T2 }]);
    await expect(writeProviderSettings(p, { phase: "SUBSCRIPTION", expectedVersion: T1.toISOString() }, "a")).rejects.toBeInstanceOf(ConflictException);
    expect(p.systemSetting.upsert).not.toHaveBeenCalled();
  });

  it("resetSettingsCaches runs registered resets", () => {
    const fn = jest.fn();
    registerSettingsCacheReset(fn);
    resetSettingsCaches();
    expect(fn).toHaveBeenCalled();
  });
});
