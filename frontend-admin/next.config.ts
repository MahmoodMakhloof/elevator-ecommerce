import type { NextConfig } from "next";
import { LEGACY_REDIRECTS } from "./lib/nav/legacy-redirects";

const nextConfig: NextConfig = {
  // Don't advertise the framework in an `X-Powered-By` response header.
  poweredByHeader: false,
  // Removed pages: the page itself and anything under it.
  redirects: async () => [
    // The lift price card was a tab of the settings; it has a page of its own.
    { source: "/dashboard/settings", has: [{ type: "query", key: "tab", value: "calculator" }], destination: "/dashboard/lift-prices", permanent: false },
    ...LEGACY_REDIRECTS.flatMap(({ from, to }) => [
      { source: from, destination: to, permanent: false },
      { source: `${from}/:rest*`, destination: to, permanent: false },
    ]),
  ],
  // Disable standalone mode in development for faster hot reload
  ...(process.env.NODE_ENV === "production" && { output: "standalone" }),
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
      {
        protocol: "https",
        hostname: "res.cloudinary.com",
        pathname: "/**",
      },
    ],
    // Disable image optimization to serve uploaded images directly
    unoptimized: true,
  },
};

export default nextConfig;
