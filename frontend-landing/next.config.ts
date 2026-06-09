import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Proxy /marketplace/* requests to the client app in development
  // Using rewrites instead of middleware because Edge Runtime cannot resolve Docker DNS
  async rewrites() {
    if (process.env.NODE_ENV !== 'development') {
      return [];
    }
    
    const clientUrl = process.env.CLIENT_APP_URL || 'http://elevator-client-dev:3004';
    
    return [
      {
        source: '/marketplace/:path*',
        destination: `${clientUrl}/marketplace/:path*`,
      },
    ];
  },
  images: {
    domains: ['res.cloudinary.com', 'api.montralift.com', 'montralift.com'],
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'res.cloudinary.com',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'api.montralift.com',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'montralift.com',
        pathname: '/**',
      },
    ],
    formats: ['image/avif', 'image/webp'],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048, 3840],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
    unoptimized: true,
  },
  compress: true,
  typescript: {
    // Match frontend-client: don't let type-only errors block production builds.
    ignoreBuildErrors: true,
  },
};

export default nextConfig;
