import { GoneException } from '@nestjs/common';
import { t } from '../i18n/i18n';

/**
 * Owner decision 2026-12-06: Montra does not install or maintain elevators
 * itself. Installation, maintenance, repair and modernization are an open
 * market: the customer posts a technician request (POST /service-jobs) and
 * verified technicians/companies send offers, each with its own visit fee and
 * price. The managed booking (ServiceRequest: inspection fee paid to Montra →
 * visit → quote → deposit) stops taking NEW customer requests.
 *
 * Existing requests are untouched: every read, customer action on an existing
 * request (receipt, quote accept/decline, deposit, cancel) and every admin
 * action keeps working. Re-enable new bookings with MANAGED_SERVICES_ENABLED=true.
 */
export const MANAGED_SERVICE_PAUSED_CODE = 'MANAGED_SERVICE_PAUSED';

/** MANAGED_SERVICES_ENABLED: "true" / "1" / "yes" (any case) turns it on; unset, empty or anything else = off. */
export function managedServicesEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  const raw = (env.MANAGED_SERVICES_ENABLED ?? '').trim().toLowerCase();
  return raw === 'true' || raw === '1' || raw === 'yes';
}

/** Registry key (docs/SETTINGS.md): the admin switch. */
export const MANAGED_SERVICES_SETTING_KEY = 'services.managedEnabled';

/**
 * Whether new managed bookings are accepted: a stored admin value ("1"/"0") wins; with none stored the env var
 * MANAGED_SERVICES_ENABLED is the fallback (true/1/yes as before); unset = off. Never throws (a failed read = env).
 */
export async function isManagedServicesEnabled(
  prisma: { systemSetting: { findUnique: (args: any) => Promise<{ value: string | null } | null> } },
  env: NodeJS.ProcessEnv = process.env,
): Promise<boolean> {
  try {
    const row = await prisma.systemSetting.findUnique({ where: { key: MANAGED_SERVICES_SETTING_KEY }, select: { value: true } });
    const v = (row?.value ?? '').trim().toLowerCase();
    if (v === '1' || v === 'true') return true;
    if (v === '0' || v === 'false') return false;
  } catch {
    /* fall through to the env fallback */
  }
  return managedServicesEnabled(env);
}

/** 410 Gone with a stable code and a localized message pointing to the technician request. */
export function managedServicePaused(locale?: string | null): GoneException {
  return new GoneException({
    statusCode: 410,
    error: 'Gone',
    code: MANAGED_SERVICE_PAUSED_CODE,
    message: t(locale, 'services.managedPaused'),
    next: { endpoint: 'POST /service-jobs', screen: '/technicians/request' },
  });
}
