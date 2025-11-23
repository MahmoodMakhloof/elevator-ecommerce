import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    externalDir: true,
    // Add more aggressive exclude patterns for Turbopack
    exclude: [
      "/Users/mahmood/.Trash",
      "/var/folders",
      "**/.git/**",
      "**/node_modules/**",
    ],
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
        hostname: "images.unsplash.com",
        pathname: "/**",
      },
    ],
    // Disable image optimization in development to allow localhost images
    unoptimized: process.env.NODE_ENV === "development",
  },
};

export default nextConfig;
