import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  basePath: "/marketplace",
  // Disable standalone mode in development for faster hot reload
  ...(process.env.NODE_ENV === "production" && { output: "standalone" }),
  experimental: {
    externalDir: true,
  },
  images: {
    remotePatterns: [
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
      {
        protocol: "https",
        hostname: "api.montralifts.com",
        pathname: "/uploads/**",
      },
      {
        protocol: "https",
        hostname: "images.unsplash.com",
        pathname: "/**",
      },
    ],
    // Disable image optimization to serve uploaded images directly
    unoptimized: true,
  },
  typescript: {
    // !! WARN !!
    // Dangerously allow production builds to successfully complete even if
    // your project has type errors.
    // !! WARN !!
    ignoreBuildErrors: true,
  },
};

export default nextConfig;
