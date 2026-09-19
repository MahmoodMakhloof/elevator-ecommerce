import type { MetadataRoute } from "next";

/**
 * This is a private dashboard, not a public surface. nginx also sends
 * `X-Robots-Tag: noindex, nofollow` for this host; both exist because the
 * header can be lost behind a future proxy change, and neither is expensive.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", disallow: "/" },
  };
}
