/**
 * The one gate every settings write goes through (PATCH /admin/settings/all,
 * PATCH /admin/settings, POST /company-settings/batch, PATCH
 * /admin/settings/pricing).
 *
 * Two jobs:
 *  1. VALIDATE each key/value against the settings registry (type, min/max,
 *     options, custom validators). A rejected value names the key.
 *  2. DETECT LOST UPDATES. A row's `updatedAt` is its version. A writer that
 *     read a value sends it back as `expectedUpdatedAt`; if the row changed in
 *     between, the write is refused with 409 instead of silently overwriting
 *     the newer value. A write without an expected version is still accepted
 *     (older clients and scripts keep working) but is logged.
 *
 * Keys that are not in the registry are legacy tunables (assignment_*,
 * company.phone fallback, ...) edited by the generic key/value editor. They are
 * accepted after a key-format and value-type check, never type-validated.
 */
import { BadRequestException, ConflictException, Logger } from "@nestjs/common";
import {
  SettingDefinition,
  SettingStore,
  getSettingDefinition,
  validateSettingValue,
} from "./settings-registry";

const logger = new Logger("SettingsWriteGuard");

export const SETTING_KEY_PATTERN = /^[A-Za-z0-9_.:-]{1,100}$/;
export const MAX_SETTING_VALUE_LENGTH = 65_000;

export interface SettingWrite {
  key: string;
  value: unknown;
  /**
   * ISO `updatedAt` the writer last read. `null` = the writer saw no stored
   * row (default value), so any stored row now means someone else wrote it.
   * `undefined` = unchecked (legacy client).
   */
  expectedUpdatedAt?: string | null;
}

export interface CheckedSettingWrite {
  key: string;
  value: string;
  expectedUpdatedAt?: string | null;
  /** Registry definition, when the key is declared there. */
  definition?: SettingDefinition;
}

export interface WriteGuardOptions {
  /** Store the endpoint writes to; a registry key living in the other store is refused. */
  store?: SettingStore;
  /** Accept keys the registry does not declare (legacy raw editors). */
  allowUnknown: boolean;
}

/** Normalise one raw value to the string that will be stored. */
function toStoredString(key: string, value: unknown): string {
  if (value === undefined || value === null) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  throw new BadRequestException(`${key}: القيمة يجب أن تكون نصًا (value must be a string)`);
}

/**
 * Validate a batch of writes. Throws 400 naming the offending key(s); returns
 * the normalised writes otherwise. Pure: no database access.
 */
export function validateSettingWrites(
  writes: SettingWrite[],
  options: WriteGuardOptions,
): CheckedSettingWrite[] {
  if (!Array.isArray(writes) || writes.length === 0) {
    throw new BadRequestException("لا توجد إعدادات للحفظ (no settings provided)");
  }

  const errors: string[] = [];
  const checked: CheckedSettingWrite[] = [];
  const unknown: string[] = [];

  for (const write of writes) {
    const key = typeof write?.key === "string" ? write.key.trim() : "";
    if (!SETTING_KEY_PATTERN.test(key)) {
      errors.push(`${key || "(empty key)"}: مفتاح غير صالح (invalid key)`);
      continue;
    }

    const definition = getSettingDefinition(key);
    if (!definition && !options.allowUnknown) {
      unknown.push(key);
      continue;
    }
    if (definition && options.store && definition.store !== options.store) {
      errors.push(
        `${key}: هذا الإعداد يُحفظ في مخزن "${definition.store}" ولا يُكتب من هذه الواجهة ` +
          `(this key belongs to the ${definition.store} store)`,
      );
      continue;
    }

    let value: string;
    try {
      value = toStoredString(key, write.value);
    } catch (error) {
      errors.push((error as Error).message);
      continue;
    }
    if (value.length > MAX_SETTING_VALUE_LENGTH) {
      errors.push(`${key}: القيمة أطول من المسموح (value too long)`);
      continue;
    }

    if (definition) {
      const problem = validateSettingValue(definition, value);
      if (problem) {
        errors.push(`${key} — ${problem}`);
        continue;
      }
      value = value.trim();
    }

    checked.push({ key, value, expectedUpdatedAt: write.expectedUpdatedAt, definition });
  }

  if (unknown.length > 0) {
    // Same text the unified screen has always returned for a typo'd key.
    throw new BadRequestException(`إعدادات غير معروفة: ${unknown.join(", ")}`);
  }
  if (errors.length > 0) {
    throw new BadRequestException(errors.join(" — "));
  }
  return checked;
}

/** Version string a row exposes to readers. */
export function versionOf(updatedAt: Date | string | null | undefined): string | null {
  if (!updatedAt) return null;
  const date = updatedAt instanceof Date ? updatedAt : new Date(updatedAt);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/**
 * Keys whose stored row no longer matches what the writer read. Pure.
 * `current` maps key to updatedAt of the stored row (absent = no row).
 */
export function findStaleKeys(
  writes: Array<{ key: string; expectedUpdatedAt?: string | null }>,
  current: Map<string, Date | string>,
): string[] {
  const stale: string[] = [];
  for (const write of writes) {
    if (write.expectedUpdatedAt === undefined) continue;
    const row = current.get(write.key);
    if (write.expectedUpdatedAt === null) {
      if (row) stale.push(write.key);
      continue;
    }
    const expected = new Date(write.expectedUpdatedAt).getTime();
    const actual = row ? new Date(row).getTime() : NaN;
    // An unparseable expected version can never match: treat as stale rather than guess.
    if (Number.isNaN(expected) || Number.isNaN(actual) || expected !== actual) stale.push(write.key);
  }
  return stale;
}

/** Stale-since check for editors that hold one snapshot time for a whole group. */
export function findKeysChangedSince(
  keys: string[],
  snapshot: string,
  current: Map<string, Date | string>,
): string[] {
  const since = new Date(snapshot).getTime();
  return keys.filter((key) => {
    const row = current.get(key);
    if (!row) return false;
    return Number.isNaN(since) || new Date(row).getTime() > since;
  });
}

/** 409 whose body the admin UI recognises by `code`. */
export function staleWriteException(keys: string[]): ConflictException {
  return new ConflictException({
    statusCode: 409,
    code: "SETTINGS_STALE",
    keys,
    message:
      `Settings changed since you loaded this page (${keys.join(", ")}). Reload and re-apply your change. ` +
      `تم تعديل هذه الإعدادات بعد تحميل الصفحة (${keys.join("، ")}). أعد تحميل الصفحة ثم أعد إدخال التعديل.`,
  });
}

/** Log writes that carry no expected version (legacy clients) once per call. */
export function logUncheckedWrites(source: string, writes: Array<{ key: string; expectedUpdatedAt?: string | null }>) {
  const unchecked = writes.filter((w) => w.expectedUpdatedAt === undefined).map((w) => w.key);
  if (unchecked.length > 0) {
    logger.warn(`${source}: ${unchecked.length} write(s) without expectedUpdatedAt (no lost-update protection): ${unchecked.join(", ")}`);
  }
}

/** The only Prisma surface the stale check needs. */
export interface SettingVersionReader {
  companySetting: { findMany: (args: any) => Promise<Array<{ key: string; updatedAt: Date }>> };
  systemSetting: { findMany: (args: any) => Promise<Array<{ key: string; updatedAt: Date }>> };
}

/** Read the stored row versions for keys in one store. */
export async function readStoredVersions(
  prisma: SettingVersionReader,
  store: SettingStore,
  keys: string[],
): Promise<Map<string, Date>> {
  if (keys.length === 0) return new Map();
  const table = store === "company" ? prisma.companySetting : prisma.systemSetting;
  const rows = await table.findMany({ where: { key: { in: keys } }, select: { key: true, updatedAt: true } });
  return new Map(rows.map((r) => [r.key, r.updatedAt]));
}

/** Throw 409 when any checked write is stale in `store`; otherwise log legacy writes. */
export async function assertWritesFresh(
  prisma: SettingVersionReader,
  store: SettingStore,
  writes: Array<{ key: string; expectedUpdatedAt?: string | null }>,
  source: string,
): Promise<void> {
  logUncheckedWrites(source, writes);
  const checked = writes.filter((w) => w.expectedUpdatedAt !== undefined);
  if (checked.length === 0) return;
  const current = await readStoredVersions(prisma, store, checked.map((w) => w.key));
  const stale = findStaleKeys(checked, current);
  if (stale.length > 0) throw staleWriteException(stale);
}

/** Newest `updatedAt` among the stored rows of `keys` in the system store, ISO; null when none are stored. */
export async function readOwnedSettingsVersion(
  prisma: Pick<SettingVersionReader, "systemSetting">,
  keys: string[],
): Promise<string | null> {
  const current = await readStoredVersions(prisma as SettingVersionReader, "system", keys);
  const newest = [...current.values()].sort((a, b) => b.getTime() - a.getTime())[0];
  return versionOf(newest);
}

/**
 * Gate for an editor that owns a fixed group of system-store keys with its own
 * typed DTO: registry-validate the keys this request writes, then refuse with
 * 409 when any of them changed after the editor loaded (`expectedVersion`, the
 * `version` the read returned). A write without a version is accepted and logged.
 */
export async function guardOwnedSettingsWrite(
  prisma: Pick<SettingVersionReader, "systemSetting">,
  planned: Array<{ key: string; value: unknown }>,
  expectedVersion: string | undefined,
  source: string,
): Promise<void> {
  if (planned.length === 0) return;
  validateSettingWrites(planned, { store: "system", allowUnknown: true });
  if (expectedVersion === undefined) {
    logger.warn(`${source}: write without expectedVersion (${planned.map((p) => p.key).join(", ")})`);
    return;
  }
  const keys = planned.map((p) => p.key);
  const current = await readStoredVersions(prisma as SettingVersionReader, "system", keys);
  const stale = findKeysChangedSince(keys, expectedVersion, current);
  if (stale.length > 0) throw staleWriteException(stale);
}
