/** A guide's address. On its own, so the browser's half of the pages does not load every article for it. */
export const guideHref = (slug: string) => `/guides/${encodeURIComponent(slug)}`

/** A request to the traders for a part by name, with the guide it was read in: the existing title + note prefill of /market (lib/fault-codes/request.ts). */
export const askForPart = (part: string, guide: string) => `/market?${new URLSearchParams({ from: 'fault', title: part.slice(0, 200), note: `من دليل الصيانة: ${guide}`.slice(0, 500) })}`
