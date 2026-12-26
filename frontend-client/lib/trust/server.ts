import "server-only";
import { fetchFromApi, nullIfNotFound } from "@/lib/api/server";
import type { CompletedProject, ReviewSummary, ShowcaseClient } from "./types";

/**
 * Server reads for the trust signals (Montra rating, projects gallery). They
 * never throw into a render tree: a failing API just hides the block. The
 * gallery's own pages are the exception: there an empty answer means «no such page».
 */
export async function fetchReviewSummary(): Promise<ReviewSummary | null> {
  try {
    const s = await fetchFromApi<ReviewSummary>("/client/reviews/summary", undefined, { revalidate: 600 });
    return s && typeof s.count === "number" ? s : null;
  } catch {
    return null;
  }
}

async function readCompletedProjects(): Promise<CompletedProject[]> {
  const res = await fetchFromApi<{ items: CompletedProject[] }>("/client/completed-projects", undefined, { revalidate: 300 });
  return Array.isArray(res.items) ? res.items : [];
}

export async function fetchCompletedProjects(): Promise<CompletedProject[]> {
  return readCompletedProjects().catch(() => []);
}

/**
 * For the gallery page, which is «not found» while empty: [] only when there are none, so a refresh in a bad minute
 * keeps the page that was there. A build may have no API to ask; it starts empty and fills at the first refresh.
 */
export function fetchGallery(): Promise<CompletedProject[]> {
  return process.env.NEXT_PHASE === "phase-production-build" ? fetchCompletedProjects() : readCompletedProjects();
}

export async function fetchCompletedProject(id: string): Promise<CompletedProject | null> {
  return nullIfNotFound(fetchFromApi<CompletedProject>(`/client/completed-projects/${encodeURIComponent(id)}`, undefined, { revalidate: 300 }));
}

export async function fetchShowcaseClients(): Promise<ShowcaseClient[]> {
  try {
    const res = await fetchFromApi<{ items: ShowcaseClient[] }>("/client/showcase-clients", undefined, {
      revalidate: 300,
    });
    return Array.isArray(res.items) ? res.items.filter((c) => typeof c.logo === "string" && c.logo) : [];
  } catch {
    return [];
  }
}
