import type { NextConfig } from "next";

const nextConfig: NextConfig = {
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
    // Disable image optimization in development to allow localhost images
    unoptimized: process.env.NODE_ENV === "development",
  },
};

export default nextConfig;
