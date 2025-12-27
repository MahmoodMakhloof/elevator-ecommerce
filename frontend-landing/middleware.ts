import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

// Force no-store caching for all landing pages to avoid stale HTML/light mode from edge caches.
// Also proxy /marketplace/* requests to the client app in development.
export async function middleware(req: NextRequest) {
  // Proxy /marketplace/* requests (including _next assets) to the client app in development
  if (process.env.NODE_ENV === 'development' && req.nextUrl.pathname.startsWith('/marketplace')) {
    const clientUrl = process.env.CLIENT_APP_URL || 'http://elevator-client-dev:3004';
    
    // Keep the full path including /marketplace since client app has basePath: "/marketplace"
    // /marketplace/items -> /marketplace/items
    // /marketplace -> /marketplace
    const clientPath = req.nextUrl.pathname;
    
    const url = new URL(clientPath + req.nextUrl.search, clientUrl);
    
    try {
      const response = await fetch(url.toString(), {
        method: req.method,
        headers: {
          ...Object.fromEntries(req.headers.entries()),
          host: url.host,
        },
        body: req.method !== 'GET' && req.method !== 'HEAD' ? await req.text() : undefined,
      });

      const contentType = response.headers.get('content-type') || '';
      const body = contentType.includes('text') || contentType.includes('json') || contentType.includes('javascript')
        ? await response.text()
        : await response.arrayBuffer();

      const proxyResponse = new NextResponse(body, {
        status: response.status,
        statusText: response.statusText,
        headers: {
          ...Object.fromEntries(response.headers.entries()),
          'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
        },
      });

      return proxyResponse;
    } catch (error) {
      console.error('Proxy error:', error);
      return NextResponse.json({ error: 'Proxy failed' }, { status: 502 });
    }
  }

  // For other requests, apply cache headers
  const res = NextResponse.next();
  res.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
  res.headers.set('Pragma', 'no-cache');
  res.headers.set('Expires', '0');
  return res;
}

export const config = {
  matcher: ['/marketplace/:path*'],
};
