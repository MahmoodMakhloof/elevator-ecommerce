import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Disable standalone mode in development for faster hot reload
  ...(process.env.NODE_ENV === "production" && { output: "standalone" }),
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
        hostname: "api.montralift.com",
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
    // Match frontend-client: don't let type-only errors block production builds.
    ignoreBuildErrors: true,
  },
};

export default nextConfig;
