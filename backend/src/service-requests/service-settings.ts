import { ServiceType } from '@prisma/client';
import { SettingsFacadeService } from '../settings/settings-facade.service';
import { getSettingDefinition } from '../settings/settings-registry';

export const SERVICE_FEE_KEYS: Record<ServiceType, string> = {
  NEW_INSTALLATION: 'services.feeNewInstallation',
  REPAIR: 'services.feeRepair',
  MAINTENANCE_CONTRACT: 'services.feeMaintenanceContract',
  MODERNIZATION: 'services.feeModernization',
};

export interface ServicesConfig {
  fees: Record<ServiceType, number>;
  depositPercent: number;
  emergencyPhone: string;
}

/**
 * The registry-declared default for `key`, as a number. This is the single
 * source of truth for "what a blanked/garbage setting falls back to" — never
 * hardcode a fallback here, or a stored `""` (a deliberately cleared field —
 * SettingsFacadeService.readValues prefers the stored value over the
 * registry default) would resolve to that hardcoded number instead of the
 * real default.
 */
const registryDefault = (key: string): number => Number(getSettingDefinition(key)?.defaultValue ?? 0);

const num = (v: string | undefined, fallback: number) => {
  const t = (v ?? '').trim();
  if (t === '') return fallback;
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
};

export async function readServicesConfig(facade: SettingsFacadeService): Promise<ServicesConfig> {
  const v = await facade.getValues([
    ...Object.values(SERVICE_FEE_KEYS),
    'services.depositPercent',
    'services.emergencyPhone',
    'contact.phonePrimary',
  ]);
  const fees = Object.fromEntries(
    (Object.keys(SERVICE_FEE_KEYS) as ServiceType[]).map((t) => {
      const key = SERVICE_FEE_KEYS[t];
      return [t, num(v[key], registryDefault(key))];
    }),
  ) as Record<ServiceType, number>;
  return {
    fees,
    depositPercent: Math.min(
      100,
      num(v['services.depositPercent'], registryDefault('services.depositPercent')),
    ),
    emergencyPhone: v['services.emergencyPhone'] || v['contact.phonePrimary'] || '',
  };
}
