/** A guide's address. On its own, so the browser's half of the pages does not load every article for it. */
export const guideHref = (slug: string) => `/guides/${encodeURIComponent(slug)}`
