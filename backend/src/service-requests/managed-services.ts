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
