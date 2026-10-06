import "server-only";
import type { BlogPost, BlogPostList, BlogCategory } from "./types";

// Mirror lib/api/client.ts base-URL resolution for server-side fetches.
const API_URL =
  (typeof window === "undefined" ? process.env.API_URL : null) ||
  process.env.NEXT_PUBLIC_API_URL ||
  "http://localhost:4422/api/v1";

const REVALIDATE = 60; // seconds — published changes surface within a minute

async function apiGet<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(`${API_URL}${path}`, {
      next: { revalidate: REVALIDATE },
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

type BlogPostsParams = {
  categorySlug?: string;
  featured?: boolean;
  page?: number;
  limit?: number;
};

export async function fetchBlogPosts(params: BlogPostsParams = {}): Promise<BlogPostList> {
  const data = await fetchBlogPostsOrNull(params);
  return data ?? { items: [], total: 0, page: 1, limit: params.limit ?? 9, pages: 0 };
}

/**
 * Same request as `fetchBlogPosts`, but `null` when the API is unreachable or
 * errors, so a page can tell "no posts yet" apart from "couldn't load".
 */
export async function fetchBlogPostsOrNull(params: BlogPostsParams = {}): Promise<BlogPostList | null> {
  const q = new URLSearchParams();
  if (params.categorySlug) q.set("categorySlug", params.categorySlug);
  if (params.featured) q.set("featured", "true");
  if (params.page) q.set("page", String(params.page));
  if (params.limit) q.set("limit", String(params.limit));
  const qs = q.toString();
  return apiGet<BlogPostList>(`/blog-posts${qs ? `?${qs}` : ""}`);
}

export async function fetchBlogPostBySlug(slug: string): Promise<BlogPost | null> {
  return apiGet<BlogPost>(`/blog-posts/slug/${encodeURIComponent(slug)}`);
}

export async function fetchBlogCategories(): Promise<BlogCategory[]> {
  const data = await apiGet<BlogCategory[]>(`/blog-categories`);
  return data ?? [];
}
