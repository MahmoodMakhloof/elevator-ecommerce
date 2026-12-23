import { listSeparator, localizeCity, localizedName, placeLabel, type InboxItem, type Locale } from '@montra/core';

/** Where a request comes from: city and governorate; the country only when it is not the trader's own. */
export function shortPlace(item: InboxItem, home: string | null | undefined, locale: Locale): string {
  if (home && item.country?.code && item.country.code !== home) return placeLabel(item, locale);
  return [...new Set([localizeCity(item.city, locale), localizedName(item.region, locale)].filter(Boolean))].join(listSeparator(locale));
}
