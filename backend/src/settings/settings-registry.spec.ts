import {
  SETTINGS_REGISTRY,
  SETTING_DOMAINS,
  SettingDefinition,
  effectiveDefault,
  isProfitSwitchOn,
  settingDomain,
  validateSettingValue,
} from "./settings-registry";
import { managedServicesEnabled } from "../service-requests/managed-services";
import { POLICY_DEFAULTS } from "../common/platform-settings.util";
import { DEFAULT_PROVIDER_SETTINGS, PROVIDER_SETTING_KEYS } from "../providers/provider-policy";
import { DEFAULT_MARKET_SETTINGS, MARKET_NUMERIC_KNOBS, MARKET_SETTING_KEYS } from "../open-market/market-phase";
import { DEFAULT_PRO_DISCOUNT_SETTINGS, PRO_DISCOUNT_KEYS } from "../pricing-engine/pro-discount";

/**
 * Registry completeness (docs/SETTINGS.md): every key is fully described in
 * both languages, belongs to one of the ten domains and ships a default its
 * own validation accepts. A key appended in the old shape (Arabic only) fails
 * here until it gets labelEn/descriptionEn.
 */
const ARABIC = /[؀-ۿ]/;
const nonEmpty = (v: string | undefined) => typeof v === "string" && v.trim().length > 0;
const byKey = (key: string) => SETTINGS_REGISTRY.find((d) => d.key === key) as SettingDefinition;

describe("settings registry completeness", () => {
  it("has exactly the ten business domains, each once", () => {
    const ids = SETTING_DOMAINS.map((d) => d.id);
    expect(ids.sort()).toEqual(
      ["cabin", "catalog", "communication", "identity", "markets", "money", "platform", "projects", "services", "store"].sort(),
    );
    for (const d of SETTING_DOMAINS) {
      expect(ARABIC.test(d.labelAr)).toBe(true);
      expect(ARABIC.test(d.descriptionAr)).toBe(true);
      expect(nonEmpty(d.labelEn) && !ARABIC.test(d.labelEn)).toBe(true);
      expect(nonEmpty(d.descriptionEn) && !ARABIC.test(d.descriptionEn)).toBe(true);
    }
  });

  it("declares no duplicate keys", () => {
    const keys = SETTINGS_REGISTRY.map((d) => d.key);
    const dupes = keys.filter((k, i) => keys.indexOf(k) !== i);
    expect(dupes).toEqual([]);
  });

  it("gives every key an Arabic and an English label and description", () => {
    const missing = SETTINGS_REGISTRY.filter(
      (d) =>
        !nonEmpty(d.label) ||
        !ARABIC.test(d.label) ||
        !nonEmpty(d.description) ||
        !ARABIC.test(d.description ?? "") ||
        !nonEmpty(d.labelEn) ||
        ARABIC.test(d.labelEn ?? "") ||
        !nonEmpty(d.descriptionEn) ||
        ARABIC.test(d.descriptionEn ?? ""),
    ).map((d) => d.key);
    expect(missing).toEqual([]);
  });

  it("puts every key in one of the ten domains", () => {
    const domainIds = new Set(SETTING_DOMAINS.map((d) => d.id));
    const orphans = SETTINGS_REGISTRY.filter((d) => !(d.domain || d.tab) || !domainIds.has(settingDomain(d))).map((d) => d.key);
    expect(orphans).toEqual([]);
  });

  it("ships defaults that pass the key's own validation and bounds", () => {
    const bad: string[] = [];
    for (const d of SETTINGS_REGISTRY) {
      if (d.min !== undefined && d.max !== undefined && d.min > d.max) bad.push(`${d.key}: min > max`);
      if ((d.min !== undefined || d.max !== undefined) && d.type !== "number") bad.push(`${d.key}: bounds on a non-number`);
      const def = d.defaultValue ?? "";
      if (def === "") continue;
      const error = validateSettingValue(d, def);
      if (error) bad.push(`${d.key}: ${error}`);
    }
    expect(bad).toEqual([]);
  });

  it("gives every business number a default (only display/contact numbers may be blank)", () => {
    const blank = SETTINGS_REGISTRY.filter((d) => d.type === "number" && d.store === "system" && !nonEmpty(d.defaultValue)).map((d) => d.key);
    expect(blank).toEqual([]);
  });

  it("gives every select options and a default among them", () => {
    for (const d of SETTINGS_REGISTRY.filter((x) => x.type === "select")) {
      expect((d.options ?? []).length).toBeGreaterThan(1);
      expect((d.options ?? []).map((o) => o.value)).toContain(d.defaultValue);
      for (const o of d.options ?? []) {
        expect(ARABIC.test(o.labelAr)).toBe(true);
        expect(nonEmpty(o.labelEn)).toBe(true);
      }
    }
  });

  it("ships every profit switch OFF (year-1: free, switched on later from admin)", () => {
    const switches = SETTINGS_REGISTRY.filter((d) => d.profitSwitch);
    expect(switches.length).toBeGreaterThan(0);
    const on = switches.filter((d) => isProfitSwitchOn(d, d.defaultValue)).map((d) => d.key);
    expect(on).toEqual([]);
  });

  it("keeps structured values read-only (adminHref) and never public", () => {
    for (const d of SETTINGS_REGISTRY.filter((x) => x.adminHref)) {
      expect(d.adminHref?.startsWith("/dashboard/")).toBe(true);
      expect(d.isPublic).toBeFalsy();
    }
  });
});

describe("registry defaults match the code they replaced (behaviour unchanged)", () => {
  const num = (key: string) => Number(byKey(key)?.defaultValue);

  it("platform policy keys", () => {
    for (const [key, value] of Object.entries(POLICY_DEFAULTS)) {
      expect({ key, value: num(key) }).toEqual({ key, value });
    }
  });

  it("provider settings", () => {
    expect(byKey(PROVIDER_SETTING_KEYS.phase).defaultValue).toBe(DEFAULT_PROVIDER_SETTINGS.phase);
    expect(num(PROVIDER_SETTING_KEYS.freeJobsPerMonth)).toBe(DEFAULT_PROVIDER_SETTINGS.freeJobsPerMonth);
    // BOOKING phase and its commission were removed (year-1 model): never registered.
    expect(byKey('providers.bookingCommissionPercent')).toBeUndefined();
    expect((byKey(PROVIDER_SETTING_KEYS.phase).options ?? []).map((o) => o.value)).toEqual(['OPEN', 'SUBSCRIPTION']);
    expect(num(PROVIDER_SETTING_KEYS.jobTtlDays)).toBe(DEFAULT_PROVIDER_SETTINGS.jobTtlDays);
    expect(byKey(PROVIDER_SETTING_KEYS.contractBilling).defaultValue).toBe(DEFAULT_PROVIDER_SETTINGS.contractBilling ? "1" : "0");
    expect(num(PROVIDER_SETTING_KEYS.contractCommissionPercent)).toBe(DEFAULT_PROVIDER_SETTINGS.contractCommissionPercent);
  });

  it("open-market settings", () => {
    expect(byKey(MARKET_SETTING_KEYS.phase).defaultValue).toBe(DEFAULT_MARKET_SETTINGS.phase);
    expect(num(MARKET_SETTING_KEYS.freeOffersPerMonth)).toBe(DEFAULT_MARKET_SETTINGS.freeOffersPerMonth);
    expect(num(MARKET_SETTING_KEYS.rescueHours)).toBe(DEFAULT_MARKET_SETTINGS.rescueHours);
    // Timings and widening knobs: the registry default is the code default (behaviour unchanged).
    for (const [k, min, max] of MARKET_NUMERIC_KNOBS) {
      const def = byKey(MARKET_SETTING_KEYS[k]);
      expect({ k, value: num(MARKET_SETTING_KEYS[k]) }).toEqual({ k, value: DEFAULT_MARKET_SETTINGS[k] });
      expect({ k, min: def.min, max: def.max }).toEqual({ k, min, max });
    }
    expect(byKey(MARKET_SETTING_KEYS.widenEnabled).defaultValue).toBe(DEFAULT_MARKET_SETTINGS.widenEnabled ? "1" : "0");
  });

  it("pro discount settings", () => {
    expect(byKey(PRO_DISCOUNT_KEYS.ENABLED).defaultValue).toBe(DEFAULT_PRO_DISCOUNT_SETTINGS.enabled ? "1" : "0");
    expect(num(PRO_DISCOUNT_KEYS.TECHNICIAN_PCT)).toBe(DEFAULT_PRO_DISCOUNT_SETTINGS.technicianPct);
    expect(num(PRO_DISCOUNT_KEYS.COMPANY_PCT)).toBe(DEFAULT_PRO_DISCOUNT_SETTINGS.companyPct);
    expect(num(PRO_DISCOUNT_KEYS.MIN_MARGIN_PCT)).toBe(DEFAULT_PRO_DISCOUNT_SETTINGS.minMarginPct);
    expect(num(PRO_DISCOUNT_KEYS.MAX_COMBINED_PCT)).toBe(DEFAULT_PRO_DISCOUNT_SETTINGS.maxCombinedPct);
  });

  it("services.managedEnabled keeps the old env behaviour: off when unset, the env var is the fallback", () => {
    const d = byKey("services.managedEnabled");
    expect(d.type).toBe("boolean");
    expect(d.defaultValue).toBe("0");
    expect(d.envFallback).toBe("MANAGED_SERVICES_ENABLED");
    expect(managedServicesEnabled({})).toBe(false);
  });

  it("constants moved into the registry keep their old values", () => {
    expect(num("services.jobsPerDay")).toBe(5);
    expect(num("services.jobsPerDayPro")).toBe(15);
    expect(num("services.offersPerDay")).toBe(60);
    expect(num("services.contractProposalsPerDay")).toBe(20);
    expect(num("services.profileContactsPerDay")).toBe(20);
    expect(num("tenders.createPerDay")).toBe(10);
    expect(num("moderation.reportsPerDay")).toBe(20);
    expect(num("returns.escalationDays")).toBe(3);
    expect(num("listings.priceReviewDeviationPct")).toBe(50);
    expect(num("listings.priceWarnDeviationPct")).toBe(25);
    expect(num("listings.ownPriceReviewChangePct")).toBe(60);
  });
});

describe("registry helpers", () => {
  it("honours a legacy env var only when nothing better is set and it is valid", () => {
    const d = byKey("services.jobsPerDay");
    expect(effectiveDefault(d, {})).toBe("5");
    expect(effectiveDefault(d, { SERVICE_JOBS_PER_DAY: "8" })).toBe("8");
    expect(effectiveDefault(d, { SERVICE_JOBS_PER_DAY: "abc" })).toBe("5");
    expect(effectiveDefault(d, { SERVICE_JOBS_PER_DAY: "0" })).toBe("5");
    expect(effectiveDefault(byKey("tenders.createPerDay"), { SERVICE_JOBS_PER_DAY: "8" })).toBe("10");
  });

  it("reads profit switch state for selects, numbers and booleans", () => {
    expect(isProfitSwitchOn(byKey("market.phase"), "OPEN")).toBe(false);
    expect(isProfitSwitchOn(byKey("market.phase"), "QUOTA")).toBe(true);
    expect(isProfitSwitchOn(byKey("tenders.entryFee"), "0")).toBe(false);
    expect(isProfitSwitchOn(byKey("tenders.entryFee"), "50")).toBe(true);
    expect(isProfitSwitchOn(byKey("providers.contractBilling"), "1")).toBe(true);
    expect(isProfitSwitchOn(byKey("usedMarket.enabled"), "1")).toBe(false);
  });

  it("maps an old-shape entry (tab only) to a domain", () => {
    expect(settingDomain({ key: "x", store: "system", type: "text", tab: "usedMarket", label: "س" })).toBe("markets");
    expect(settingDomain({ key: "x", store: "system", type: "text", label: "س" })).toBe("platform");
  });

  it("validates selects and JSON", () => {
    expect(validateSettingValue(byKey("market.phase"), "SUBSCRIPTION")).toBeNull();
    expect(validateSettingValue(byKey("market.phase"), "FREE")).not.toBeNull();
    expect(validateSettingValue(byKey("market.subscriptionPrices"), "{\"EG\":500}")).toBeNull();
    expect(validateSettingValue(byKey("market.subscriptionPrices"), "{EG:500")).not.toBeNull();
  });
});
