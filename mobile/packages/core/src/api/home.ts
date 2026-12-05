/**
 * Role home summary (V2, backend adding in parallel): one small call for the
 * numbers on the role homes (S-Tech, S-Company, S-Customer). Every field is
 * optional — the apps derive what they can from the existing list endpoints and
 * use these when present. `homeSummary()` resolves `null` while the endpoint
 * does not exist yet (404/405/501), so screens never break on an older API.
 *
 * Contract assumed (GET /me/home-summary, signed in):
 *   { role?: 'TECHNICIAN' | 'COMPANY' | 'CUSTOMER', city?, openRequests?, newOffers?,
 *     activeTenders?, teamSize?, maintenanceVisitsThisWeek?, nearbyJobs? }
 */

import { http, isApiError } from './http';

export type HomeRole = 'TECHNICIAN' | 'COMPANY' | 'CUSTOMER';

export interface HomeSummary {
  role?: HomeRole;
  /** Display place for the header («مدينة نصر»). */
  city?: string | null;
  /** My open quote requests. */
  openRequests?: number;
  /** Offers I have not opened yet (across open requests). */
  newOffers?: number;
  /** Tenders open for bids (mine or that I bid on). */
  activeTenders?: number;
  /** Company team members (S-Company header). */
  teamSize?: number;
  /** Maintenance-contract visits due this week (S-Company tile). */
  maintenanceVisitsThisWeek?: number;
  /** New «اطلب فني» jobs near a verified technician. */
  nearbyJobs?: number;
}

export async function homeSummary(signal?: AbortSignal): Promise<HomeSummary | null> {
  try {
    return await http.get<HomeSummary>('/me/home-summary', undefined, { signal });
  } catch (err) {
    if (isApiError(err) && (err.status === 404 || err.status === 405 || err.status === 501)) return null;
    throw err;
  }
}
