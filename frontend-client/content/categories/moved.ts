/**
 * Shelves that moved when the catalogue was divided by the parts of the lift (2026-12-26): old address → new one.
 * The category page answers them with a permanent redirect, so links in articles, in search results and in people's
 * messages keep working. The same list is in the migration `20261226120000_catalogue_by_part`.
 */
export const MOVED_CATEGORIES: Record<string, string> = {
  "door-locks-and-cams": "door-locks",
  batteries: "batteries-and-chargers",
  "transformers-and-chargers": "transformers-and-bridges",
  "call-stations-and-cops": "car-operating-panels",
  "electrical-components": "control-systems",
  "safety-components": "governors-and-safety-gear",
};
