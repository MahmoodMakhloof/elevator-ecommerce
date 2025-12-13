import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  basePath: "/marketplace",
  output: "standalone",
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
};

export default nextConfig;
