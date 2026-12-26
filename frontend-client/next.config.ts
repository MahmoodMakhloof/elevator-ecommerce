import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Don't advertise the framework in an `X-Powered-By` response header.
  poweredByHeader: false,
  // Disable standalone mode in development for faster hot reload
  ...(process.env.NODE_ENV === "production" && { output: "standalone" }),
  experimental: {
    externalDir: true,
  },
  async headers() {
    // The guide's 3D models and their pictures are always asked for by version (?v=…, content/guides/views.ts), so a
    // phone keeps them for good and a rebuilt model is a new address.
    const forever = [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }];
    // «اطلب عرض سعر» opens the same form filled in: one address for each product, and search engines listed them beside
    // the products themselves. The form alone (/market) stays. Links to a filled form carry rel="nofollow" too, and the
    // form is not in robots.txt on purpose: a page that may not be read cannot say it is not for search.
    const notForSearch = [{ key: "X-Robots-Tag", value: "noindex, follow" }];
    return [
      ...["/models/guides/:file*", "/images/guides/3d/:file*"].map((source) => ({ source, has: [{ type: "query" as const, key: "v" }], headers: forever })),
      ...["from", "title"].map((key) => ({ source: "/market", has: [{ type: "query" as const, key }], headers: notForSearch })),
    ];
  },
  // Addresses of an earlier site on this domain that search engines still show.
  async redirects() {
    return [
      { source: "/:lang(ar|en)", destination: "/", permanent: true },
      { source: "/:lang(ar|en)/download", destination: "/", permanent: true },
      { source: "/:lang(ar|en)/terms", destination: "/terms", permanent: true },
      { source: "/:lang(ar|en)/product", destination: "/items", permanent: true },
    ];
  },
  images: {
    remotePatterns: [
      // Local backend uploads are only reachable in development. Allowing
      // loopback hosts in production would let the image optimiser be
      // pointed at the container's own network.
      ...(process.env.NODE_ENV !== "production"
        ? ([
            {
              protocol: "http",
              hostname: "localhost",
              port: "4422",
              pathname: "/uploads/**",
            },
            {
              protocol: "http",
              hostname: "127.0.0.1",
              port: "4422",
              pathname: "/uploads/**",
            },
          ] as const)
        : []),
      {
        protocol: "https",
        hostname: "api.montralift.com",
        pathname: "/uploads/**",
      },
      {
        protocol: "https",
        hostname: "media.montralift.com",
        pathname: "/uploads/**",
      },
    ],
    /**
     * Optimisation ON. It was disabled, so 1,282 supplier-scraped photos were
     * served at full size with no WebP conversion, no responsive srcset
     * and no intrinsic sizing — the single largest Core Web Vitals cost on the
     * catalogue.
     *
     * `sharp` is now an explicit dependency (not merely hoisted), so Next's
     * standalone output bundles it and the Docker runtime stage — which copies
     * only .next/standalone — has it available. Without that, optimisation
     * silently degrades or fails in production.
     *
     * A long cache TTL matters more than usual here: this VPS has hit 100%
     * disk before, so variants are computed once and kept, rather than
     * regenerated. Narrow deviceSizes keeps the number of variants per image
     * bounded.
     */
    // Escape hatch: build with NEXT_IMAGE_UNOPTIMIZED=true to go straight back
    // to serving originals, without a code change or a revert. This config
    // could not be exercised end-to-end on the machine it was written on
    // (no container runtime available), so ops keeps a one-flag way out if
    // the optimiser misbehaves on the VPS.
    unoptimized: process.env.NEXT_IMAGE_UNOPTIMIZED === "true",
    // WebP only. AVIF encoding was the attack surface of GHSA-2xp9-vwfh-vxw4
    // (unauthenticated RCE in the image optimiser); the patched Next.js fixes
    // it, and dropping AVIF keeps that code path unreachable regardless.
    formats: ["image/webp"],
    deviceSizes: [640, 828, 1080, 1920],
    imageSizes: [96, 256, 384],
    minimumCacheTTL: 60 * 60 * 24 * 30, // 30 days
  },
};

export default nextConfig;
