import { BadRequestException, Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import {
  SETTINGS_REGISTRY,
  SETTING_TABS,
  SettingDefinition,
  getPublicSettingKeys,
  getSettingDefinition,
  getSettingsForStore,
  validateSettingValue,
} from "./settings-registry";

/** Nested, prefix-grouped view of the settings the storefront may read. */
export interface PublicSiteConfig {
  [group: string]: Record<string, string>;
}

/**
 * Reads and writes registry-declared settings, hiding the fact that they live
 * in two different tables. The admin screen and the public site-config
 * endpoint both go through here; neither knows about CompanySetting or
 * SystemSetting.
 */
@Injectable()
export class SettingsFacadeService {
  constructor(private prisma: PrismaService) {}

  /** Everything the admin settings screen needs to render and populate itself. */
  async getAdminSettings() {
    const values = await this.readValues(SETTINGS_REGISTRY);

    return {
      tabs: SETTING_TABS,
      definitions: SETTINGS_REGISTRY.map((d) => ({
        key: d.key,
        tab: d.tab,
        type: d.type,
        label: d.label,
        description: d.description ?? null,
        placeholder: d.placeholder ?? null,
        min: d.min ?? null,
        max: d.max ?? null,
      })),
      values,
    };
  }

  /**
   * Save a partial map of key → value. Unknown keys are rejected rather than
   * silently dropped: a typo in a key would otherwise look like a successful
   * save that changed nothing.
   */
  async updateAdminSettings(
    values: Record<string, string>,
    adminUserId?: string,
  ) {
    const entries = Object.entries(values ?? {});
    if (entries.length === 0) {
      throw new BadRequestException("مفيش إعدادات للحفظ");
    }

    const unknown = entries
      .map(([key]) => key)
      .filter((key) => !getSettingDefinition(key));
    if (unknown.length > 0) {
      throw new BadRequestException(
        `إعدادات غير معروفة: ${unknown.join(", ")}`,
      );
    }

    const errors = entries
      .map(([key, value]) =>
        validateSettingValue(
          getSettingDefinition(key) as SettingDefinition,
          value ?? "",
        ),
      )
      .filter((error): error is string => error !== null);
    if (errors.length > 0) {
      throw new BadRequestException(errors.join(" — "));
    }

    const normalized = entries.map(([key, value]) => ({
      definition: getSettingDefinition(key) as SettingDefinition,
      value: (value ?? "").trim(),
    }));

    const companyWrites = normalized
      .filter((entry) => entry.definition.store === "company")
      .map(({ definition, value }) =>
        this.prisma.companySetting.upsert({
          where: { key: definition.key },
          update: { value },
          create: { key: definition.key, value },
        }),
      );

    const systemWrites = normalized
      .filter((entry) => entry.definition.store === "system")
      .map(({ definition, value }) =>
        this.prisma.systemSetting.upsert({
          where: { key: definition.key },
          update: { value, updatedBy: adminUserId, updatedAt: new Date() },
          create: {
            key: definition.key,
            value,
            category: definition.tab,
            label: definition.label,
            description: definition.description,
            updatedBy: adminUserId,
          },
        }),
      );

    await this.prisma.$transaction([...companyWrites, ...systemWrites]);

    return this.getAdminSettings();
  }

  /** Values for specific registry keys (stored value, else registry default). */
  async getValues(keys: string[]): Promise<Record<string, string>> {
    const definitions = keys
      .map((key) => getSettingDefinition(key))
      .filter((d): d is SettingDefinition => Boolean(d));
    return this.readValues(definitions);
  }

  /**
   * The storefront's view: public settings only, grouped by key prefix.
   *
   * The whitelist is explicit (`isPublic` on each definition), so a new key is
   * private until someone deliberately opts it in.
   */
  async getPublicSiteConfig(): Promise<PublicSiteConfig> {
    const publicKeys = new Set(getPublicSettingKeys());
    const definitions = SETTINGS_REGISTRY.filter((d) => publicKeys.has(d.key));
    const values = await this.readValues(definitions);

    const config: PublicSiteConfig = {};
    for (const definition of definitions) {
      const value = values[definition.key];
      if (!value) continue;
      const separator = definition.key.indexOf(".");
      const group = definition.key.slice(0, separator);
      const field = definition.key.slice(separator + 1);
      config[group] = { ...(config[group] ?? {}), [field]: value };
    }

    return config;
  }

  /** Read a set of definitions from whichever store each one lives in. */
  private async readValues(
    definitions: SettingDefinition[],
  ): Promise<Record<string, string>> {
    const companyKeys = definitions
      .filter((d) => d.store === "company")
      .map((d) => d.key);
    const systemKeys = definitions
      .filter((d) => d.store === "system")
      .map((d) => d.key);

    const [companyRows, systemRows] = await Promise.all([
      companyKeys.length
        ? this.prisma.companySetting.findMany({
            where: { key: { in: companyKeys } },
          })
        : Promise.resolve([]),
      systemKeys.length
        ? this.prisma.systemSetting.findMany({
            where: { key: { in: systemKeys } },
          })
        : Promise.resolve([]),
    ]);

    const stored = new Map<string, string>();
    for (const row of [...companyRows, ...systemRows]) {
      stored.set(row.key, row.value ?? "");
    }

    const values: Record<string, string> = {};
    for (const definition of definitions) {
      values[definition.key] =
        stored.get(definition.key) ?? definition.defaultValue ?? "";
    }
    return values;
  }

  /** Exposed for tests and callers that need the raw store split. */
  static storeKeys(store: "company" | "system"): string[] {
    return getSettingsForStore(store).map((d) => d.key);
  }
}
