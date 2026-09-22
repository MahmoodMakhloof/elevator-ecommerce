import { ServiceType } from '@prisma/client';
import { SettingsFacadeService } from '../settings/settings-facade.service';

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
    (Object.keys(SERVICE_FEE_KEYS) as ServiceType[]).map((t) => [t, num(v[SERVICE_FEE_KEYS[t]], 0)]),
  ) as Record<ServiceType, number>;
  return {
    fees,
    depositPercent: Math.min(100, num(v['services.depositPercent'], 30)),
    emergencyPhone: v['services.emergencyPhone'] || v['contact.phonePrimary'] || '',
  };
}
