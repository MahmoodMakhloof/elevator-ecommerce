/**
 * Pages that were removed because another page does the same job, or because
 * they belonged to flows Montra no longer runs (Dec 2026). Old bookmarks and
 * links inside old notifications land on the page that replaced them.
 * Used by next.config.ts; spec: __tests__/nav-config.test.ts.
 */
const D = "/dashboard";

export const LEGACY_REDIRECTS: ReadonlyArray<{ from: string; to: string }> = [
  // Regions are managed per country, with their coordinates and shipping.
  { from: `${D}/sections`, to: `${D}/countries/EG` },
  { from: `${D}/service-coverage`, to: `${D}/countries/EG` },
  // Bookings and contracts of the time Montra did the work itself.
  { from: `${D}/service-requests`, to: `${D}/providers/jobs` },
  { from: `${D}/maintenance`, to: `${D}/providers/contracts` },
  { from: `${D}/financial-reviews`, to: `${D}/wallet/withdrawals` },
  // Tabs of the one settings page.
  { from: `${D}/shipping-rates`, to: `${D}/settings?tab=shipping` },
  { from: `${D}/settings/company`, to: `${D}/settings?tab=company` },
  { from: `${D}/settings/system`, to: `${D}/settings?tab=system` },
];
