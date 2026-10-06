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

  const res = await fetch(`${API_BASE}${path}`, fetchOptions);
  if (!res.ok) {
    throw new ApiError(`Failed to fetch ${path}: ${res.status}`, res.status);
  }
  return res.json();
}

