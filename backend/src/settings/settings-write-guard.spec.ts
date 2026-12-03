import { BadRequestException, ConflictException } from "@nestjs/common";
import {
  assertWritesFresh,
  findKeysChangedSince,
  findStaleKeys,
  staleWriteException,
  validateSettingWrites,
} from "./settings-write-guard";
import { SettingsFacadeService } from "./settings-facade.service";
import { SettingsController } from "./settings.controller";
import { AdminService } from "../admin/admin.service";

const T1 = new Date("2026-12-01T10:00:00.000Z");
const T2 = new Date("2026-12-01T10:05:00.000Z");

function messageOf(fn: () => unknown): string {
  try {
    fn();
  } catch (e: any) {
    return String(e.response?.message ?? e.message);
  }
  throw new Error("expected a throw");
}

describe("validateSettingWrites", () => {
  it("rejects an invalid registry value with a message naming the key", () => {
    const msg = messageOf(() =>
      validateSettingWrites([{ key: "contact.email", value: "not-an-email" }], { allowUnknown: true }),
    );
    expect(msg).toContain("contact.email");
  });

  it("rejects an out-of-range number and an invalid boolean", () => {
    expect(() =>
      validateSettingWrites([{ key: "order_deposit_percent", value: "5" }], { store: "system", allowUnknown: true }),
    ).toThrow(BadRequestException);
    expect(() =>
      validateSettingWrites([{ key: "order_deposit_enabled", value: "yes" }], { store: "system", allowUnknown: true }),
    ).toThrow(BadRequestException);
  });

  it("accepts a valid registry value and trims it", () => {
    const [w] = validateSettingWrites([{ key: "contact.email", value: " a@b.co " }], { allowUnknown: true });
    expect(w.value).toBe("a@b.co");
  });

  it("rejects unknown keys when allowUnknown is false, accepts them when true", () => {
    expect(() => validateSettingWrites([{ key: "nope.key", value: "1" }], { allowUnknown: false })).toThrow(
      BadRequestException,
    );
    const [w] = validateSettingWrites([{ key: "company.phone", value: "+201000000000" }], { allowUnknown: true });
    expect(w.definition).toBeUndefined();
  });

  it("rejects malformed keys and object values", () => {
    expect(() => validateSettingWrites([{ key: "bad key!", value: "1" }], { allowUnknown: true })).toThrow(
      BadRequestException,
    );
    expect(() => validateSettingWrites([{ key: "x_flag", value: { a: 1 } }], { allowUnknown: true })).toThrow(
      BadRequestException,
    );
  });

  it("refuses a registry key written through the wrong store", () => {
    const msg = messageOf(() =>
      validateSettingWrites([{ key: "contact.email", value: "a@b.co" }], { store: "system", allowUnknown: true }),
    );
    expect(msg).toContain("contact.email");
  });

  it("rejects an empty batch", () => {
    expect(() => validateSettingWrites([], { allowUnknown: true })).toThrow(BadRequestException);
  });
});

describe("stale-write detection", () => {
  it("findStaleKeys: matches, mismatches, null-expected and unchecked", () => {
    const current = new Map([["a", T2], ["b", T1]]);
    expect(
      findStaleKeys(
        [
          { key: "a", expectedUpdatedAt: T1.toISOString() }, // stale
          { key: "b", expectedUpdatedAt: T1.toISOString() }, // fresh
          { key: "c", expectedUpdatedAt: null }, // no row, fresh
          { key: "a", expectedUpdatedAt: undefined }, // unchecked
          { key: "b", expectedUpdatedAt: null }, // row appeared, stale
        ],
        current,
      ),
    ).toEqual(["a", "b"]);
  });

  it("findKeysChangedSince compares against a snapshot", () => {
    const current = new Map([["a", T2], ["b", T1]]);
    expect(findKeysChangedSince(["a", "b", "z"], T1.toISOString(), current)).toEqual(["a"]);
  });

  it("staleWriteException is a 409 with code SETTINGS_STALE and both languages", () => {
    const e = staleWriteException(["k"]);
    expect(e).toBeInstanceOf(ConflictException);
    const body: any = e.getResponse();
    expect(body.code).toBe("SETTINGS_STALE");
    expect(body.message).toMatch(/Reload/);
    expect(body.message).toMatch(/أعد تحميل/);
  });

  it("assertWritesFresh throws 409 when the stored row is newer, passes otherwise", async () => {
    const prisma: any = {
      systemSetting: { findMany: jest.fn(async () => [{ key: "k", updatedAt: T2 }]) },
      companySetting: { findMany: jest.fn(async () => []) },
    };
    await expect(
      assertWritesFresh(prisma, "system", [{ key: "k", expectedUpdatedAt: T1.toISOString() }], "t"),
    ).rejects.toBeInstanceOf(ConflictException);
    await expect(
      assertWritesFresh(prisma, "system", [{ key: "k", expectedUpdatedAt: T2.toISOString() }], "t"),
    ).resolves.toBeUndefined();
    // legacy write without a version is accepted and never reads versions
    prisma.systemSetting.findMany.mockClear();
    await expect(assertWritesFresh(prisma, "system", [{ key: "k" }], "t")).resolves.toBeUndefined();
    expect(prisma.systemSetting.findMany).not.toHaveBeenCalled();
  });
});

describe("write paths share the guard", () => {
  function prismaWith(rows: { system?: any[]; company?: any[] } = {}) {
    return {
      companySetting: { findMany: jest.fn(async () => rows.company ?? []), upsert: jest.fn((a: any) => a) },
      systemSetting: { findMany: jest.fn(async () => rows.system ?? []), upsert: jest.fn((a: any) => a) },
      $transaction: jest.fn(async (ops: any[]) => ops),
    } as any;
  }

  it("unified PATCH: invalid value -> 400, stale -> 409, fresh -> saved", async () => {
    const prisma = prismaWith({ company: [{ key: "contact.email", value: "x@y.co", updatedAt: T2 }] });
    const facade = new SettingsFacadeService(prisma);
    await expect(facade.updateAdminSettings({ "contact.email": "bad" })).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      facade.updateAdminSettings({ "contact.email": "a@b.co" }, "u1", { "contact.email": T1.toISOString() }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
    await facade.updateAdminSettings({ "contact.email": "a@b.co" }, "u1", { "contact.email": T2.toISOString() });
    expect(prisma.$transaction).toHaveBeenCalled();
  });

  it("unified GET exposes per-key versions", async () => {
    const prisma = prismaWith({ company: [{ key: "contact.email", value: "x@y.co", updatedAt: T2 }] });
    const res = await new SettingsFacadeService(prisma).getAdminSettings();
    expect(res.versions["contact.email"]).toBe(T2.toISOString());
    expect(res.versions["contact.whatsapp"]).toBeNull();
  });

  it("POST /company-settings/batch: invalid -> 400, wrong store -> 400, stale -> 409", async () => {
    const prisma = prismaWith({ company: [{ key: "contact.email", updatedAt: T2 }] });
    const settings: any = { setMultipleSettings: jest.fn(async (x: any) => x) };
    const controller = new SettingsController(settings, prisma);
    await expect(controller.setMultipleSettings([{ key: "contact.email", value: "bad" }])).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(
      controller.setMultipleSettings({ settings: [{ key: "order_deposit_enabled", value: "1" }] }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      controller.setMultipleSettings([{ key: "contact.email", value: "a@b.co", expectedUpdatedAt: T1.toISOString() }]),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(settings.setMultipleSettings).not.toHaveBeenCalled();
    await controller.setMultipleSettings([{ key: "company.phone", value: "+201000000000" }]);
    expect(settings.setMultipleSettings).toHaveBeenCalledWith([{ key: "company.phone", value: "+201000000000" }].map((e) => expect.objectContaining(e)));
  });

  it("PATCH /admin/settings and /admin/settings/pricing: invalid -> 400, stale -> 409, legacy key ok", async () => {
    const prisma = prismaWith({ system: [{ key: "supplier_accept_timeout_minutes", updatedAt: T2 }] });
    prisma.systemSetting.findMany.mockImplementation(async () => [
      { key: "supplier_accept_timeout_minutes", updatedAt: T2 },
      { key: "order_deposit_percent", updatedAt: T2 },
    ]);
    const admin: any = Object.create(AdminService.prototype);
    admin.prisma = prisma;
    admin.getSystemSettings = jest.fn(async () => ({}));
    admin.getPricingSettings = jest.fn(async () => ({}));

    await expect(
      admin.updateSystemSettings([{ key: "order_deposit_percent", value: "abc" }], "u1"),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      admin.updateSystemSettings(
        [{ key: "order_deposit_percent", value: "0.2", expectedUpdatedAt: T1.toISOString() }],
        "u1",
      ),
    ).rejects.toBeInstanceOf(ConflictException);
    await admin.updateSystemSettings([{ key: "some_general_flag", value: "on" }], "u1");
    expect(prisma.systemSetting.upsert).toHaveBeenCalledTimes(1);

    await expect(
      admin.updatePricingSettings({ orderDepositPercent: 0.3, expectedVersion: T1.toISOString() }, "u1"),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});
