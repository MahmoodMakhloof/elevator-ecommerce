// Use internal Docker URL for server-side rendering, public URL for client-side
const API_BASE =
  process.env.API_URL || 
  process.env.NEXT_PUBLIC_API_URL || 
  "http://localhost:4422/api/v1";

export async function fetchFromApi<T>(
  path: string, 
  init?: RequestInit,
  options?: { revalidate?: number | false }
): Promise<T> {
  // Disable caching for banners to show updates immediately
  const shouldCache = path.includes('/banners') ? false : (options?.revalidate ?? 60);
  
  const fetchOptions: RequestInit = {
    ...init,
    ...(shouldCache !== false && { next: { revalidate: shouldCache } }),
    ...(shouldCache === false && { cache: 'no-store' }),
  };

  const res = await fetch(`${API_BASE}${path}`, fetchOptions);
  if (!res.ok) {
    throw new Error(`Failed to fetch ${path}: ${res.status}`);
  }
  return res.json();
}

