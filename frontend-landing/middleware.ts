import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

// Force no-store caching for all landing pages to avoid stale HTML/light mode from edge caches.
export function middleware(req: NextRequest) {
  const res = NextResponse.next();
  res.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
  res.headers.set('Pragma', 'no-cache');
  res.headers.set('Expires', '0');
  return res;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml).*)'],
};
