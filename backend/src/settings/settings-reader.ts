/**
 * Small readers for registry-declared numeric settings, for services that only
 * hold a PrismaService (no SettingsFacadeService injection needed).
 *
 * Resolution order for a key (same as the admin screen shows):
 *   1. the stored SystemSetting value, when it is a valid number inside the
 *      registry's min/max;
 *   2. the legacy environment variable named by `envFallback`, if valid;
 *   3. the registry `defaultValue`.
 * A failed read never throws: business limits fall back to the default rather
 * than failing the user's request (the constants they replace never failed).
 */
import { Logger } from "@nestjs/common";
import { effectiveDefault, getSettingDefinition } from "./settings-registry";

const logger = new Logger("SettingsReader");

/** The only Prisma surface the readers need (keeps them unit-testable). */
export interface SystemSettingReader {
  systemSetting: {
    // `any` keeps PrismaService (generic findMany) and small test fakes both assignable.
    findMany: (args: any) => Promise<Array<{ key: string; value: string | null }>>;
  };
}

/** Parse one value against a registry key; null when unusable. */
export function parseRegistryNumber(key: string, raw: string | null | undefined): number | null {
  const definition = getSettingDefinition(key);
  const text = (raw ?? "").trim();
  if (!definition || text === "") return null;
  const n = Number(text);
  if (!Number.isFinite(n)) return null;
  if (definition.min !== undefined && n < definition.min) return null;
  if (definition.max !== undefined && n > definition.max) return null;
  return n;
}

/** The value a key has when nothing usable is stored (env fallback, then registry default). */
export function registryNumberDefault(key: string): number {
  const definition = getSettingDefinition(key);
  if (!definition) throw new Error(`Unknown setting key: ${key}`);
  const fromDefault = parseRegistryNumber(key, effectiveDefault(definition));
  return fromDefault ?? Number(definition.defaultValue ?? 0);
}

/** Read several numeric registry keys in one query. */
export async function readRegistryNumbers<K extends string>(
  prisma: SystemSettingReader,
  keys: readonly K[],
): Promise<Record<K, number>> {
  const result = {} as Record<K, number>;
  let stored = new Map<string, string | null>();
  try {
    const rows = await prisma.systemSetting.findMany({
      where: { key: { in: [...keys] } },
      select: { key: true, value: true },
    });
    stored = new Map(rows.map((r) => [r.key, r.value]));
  } catch (error) {
    logger.warn(`Falling back to registry defaults for ${keys.join(", ")}: ${(error as Error)?.message}`);
  }
  for (const key of keys) {
    result[key] = parseRegistryNumber(key, stored.get(key)) ?? registryNumberDefault(key);
  }
  return result;
}

/** Read one numeric registry key. */
export async function readRegistryNumber(prisma: SystemSettingReader, key: string): Promise<number> {
  const values = await readRegistryNumbers(prisma, [key]);
  return values[key];
}

/** Read one boolean ("1"/"0"/"true"/"false") registry key; a failed read yields the registry default. */
export async function readRegistryBoolean(prisma: SystemSettingReader, key: string): Promise<boolean> {
  const definition = getSettingDefinition(key);
  if (!definition) throw new Error(`Unknown setting key: ${key}`);
  const parse = (raw: string | null | undefined): boolean | null => {
    const v = (raw ?? "").trim().toLowerCase();
    if (v === "1" || v === "true") return true;
    if (v === "0" || v === "false") return false;
    return null;
  };
  try {
    const rows = await prisma.systemSetting.findMany({ where: { key: { in: [key] } }, select: { key: true, value: true } });
    const stored = parse(rows[0]?.value);
    if (stored !== null) return stored;
  } catch (error) {
    logger.warn(`Falling back to registry default for ${key}: ${(error as Error)?.message}`);
  }
  return parse(effectiveDefault(definition)) ?? false;
}
