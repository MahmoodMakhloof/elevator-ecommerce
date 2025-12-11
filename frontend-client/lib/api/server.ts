// Use internal Docker URL for server-side rendering, public URL for client-side
const API_BASE =
  process.env.API_URL || 
  process.env.NEXT_PUBLIC_API_URL || 
  "http://localhost:4422/api/v1";

export async function fetchFromApi<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    next: { revalidate: 60 },
    ...init
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch ${path}: ${res.status}`);
  }
  return res.json();
}

