import "server-only";
import { fetchFromApi, nullIfNotFound } from "@/lib/api/server";
import type { BlogPost, BlogPostList, BlogCategory } from "./types";

const REVALIDATE = 60; // seconds — published changes surface within a minute

const read = <T,>(path: string) => fetchFromApi<T>(path, { headers: { Accept: "application/json" } }, { revalidate: REVALIDATE });
/** Lists degrade to empty; a single article must not (nullIfNotFound). */
const list = <T,>(path: string): Promise<T | null> => read<T>(path).catch(() => null);

export async function fetchBlogPosts(params: {
  categorySlug?: string;
  featured?: boolean;
  page?: number;
  limit?: number;
} = {}): Promise<BlogPostList> {
  const q = new URLSearchParams();
  if (params.categorySlug) q.set("categorySlug", params.categorySlug);
  if (params.featured) q.set("featured", "true");
  if (params.page) q.set("page", String(params.page));
  if (params.limit) q.set("limit", String(params.limit));
  const qs = q.toString();
  const data = await list<BlogPostList>(`/blog-posts${qs ? `?${qs}` : ""}`);
  return data ?? { items: [], total: 0, page: 1, limit: params.limit ?? 9, pages: 0 };
}

export async function fetchBlogPostBySlug(slug: string): Promise<BlogPost | null> {
  return nullIfNotFound(read<BlogPost>(`/blog-posts/slug/${encodeURIComponent(slug)}`));
}

export async function fetchBlogCategories(): Promise<BlogCategory[]> {
  const data = await list<BlogCategory[]>(`/blog-categories`);
  return data ?? [];
}
