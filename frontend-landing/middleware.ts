import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

// Force no-store caching for all landing pages to avoid stale HTML/light mode from edge caches.
// Note: /marketplace/* proxy is handled by next.config.ts rewrites (not middleware) 
// because Edge Runtime cannot resolve Docker DNS hostnames.
export async function middleware(req: NextRequest) {
  // Apply cache headers to prevent stale content
  const res = NextResponse.next();
  res.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
  res.headers.set('Pragma', 'no-cache');
  res.headers.set('Expires', '0');
  return res;
}

export const config = {
  // Match all routes except static files and API routes
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
