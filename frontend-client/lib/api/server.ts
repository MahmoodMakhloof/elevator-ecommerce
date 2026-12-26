// Use internal Docker URL for server-side rendering, public URL for client-side
const API_BASE =
  process.env.API_URL || 
  process.env.NEXT_PUBLIC_API_URL || 
  "http://localhost:4422/api/v1";

/** A non-2xx API response; `status` tells "not found" from "API trouble". */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/** Answers of a server that is counting or restarting: true in a moment, so it is asked twice more. A build without one gets no answer at all, and does not wait. */
const BUSY = new Set([429, 502, 503, 504]);
const WAITS_MS = [500, 1500];

/**
 * For the reads that decide whether a page exists: null ONLY when the API says 404 (or the address cannot be one of
 * its own, 400). Any other failure is thrown.
 *
 * Returning null on every error made a 429 or a restart a «page not found»: for Google that means «drop it». A build
 * once baked all 77 brand pages as 404 that way, and a quick crawl got 404 for fault codes that exist. Thrown, an ISR
 * refresh keeps serving the last good page, and a first render fails as a passing 500.
 */
export async function nullIfNotFound<T>(read: Promise<T>): Promise<T | null> {
  try {
    return await read;
  } catch (err) {
    if (err instanceof ApiError && (err.status === 404 || err.status === 400)) return null;
    throw err;
  }
}

export async function fetchFromApi<T>(
  path: string, 
  init?: RequestInit,
  options?: { revalidate?: number | false }
): Promise<T> {
  // Banners refresh fast, but NOT with `no-store`: a single uncached fetch
  // opts the whole route out of static rendering, and this one sat on the
  // homepage — the busiest page in the site was rebuilt from three API calls
  // on every visit and every crawl, and could not be cached at the CDN. A
  // short revalidate gives admins a banner change within the minute and keeps
  // the page static.
  const shouldCache = path.includes('/banners') ? 60 : (options?.revalidate ?? 60);

  const fetchOptions: RequestInit = {
    ...init,
    ...(shouldCache !== false && { next: { revalidate: shouldCache } }),
    ...(shouldCache === false && { cache: 'no-store' }),
  };

  let res = await fetch(`${API_BASE}${path}`, fetchOptions);
  for (const ms of WAITS_MS) {
    if (!BUSY.has(res.status)) break;
    await new Promise((done) => setTimeout(done, ms));
    // A signal of its own: without one, React answers with the first try again.
    res = await fetch(`${API_BASE}${path}`, { ...fetchOptions, signal: new AbortController().signal });
  }
  if (!res.ok) {
    throw new ApiError(`Failed to fetch ${path}: ${res.status}`, res.status);
  }
  return res.json();
}

