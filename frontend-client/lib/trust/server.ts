import "server-only";
import { fetchFromApi } from "@/lib/api/server";
import type { CompletedProject, ReviewSummary, ShowcaseClient } from "./types";

/**
 * Server reads for the trust signals (Montra rating, projects gallery). They
 * never throw into a render tree: a failing API just hides the block.
 */
export async function fetchReviewSummary(): Promise<ReviewSummary | null> {
  try {
    const s = await fetchFromApi<ReviewSummary>("/client/reviews/summary", undefined, { revalidate: 600 });
    return s && typeof s.count === "number" ? s : null;
  } catch {
    return null;
  }
}

export async function fetchCompletedProjects(): Promise<CompletedProject[]> {
  try {
    const res = await fetchFromApi<{ items: CompletedProject[] }>("/client/completed-projects", undefined, {
      revalidate: 300,
    });
    return Array.isArray(res.items) ? res.items : [];
  } catch {
    return [];
  }
}

export async function fetchCompletedProject(id: string): Promise<CompletedProject | null> {
  try {
    return await fetchFromApi<CompletedProject>(`/client/completed-projects/${encodeURIComponent(id)}`, undefined, {
      revalidate: 300,
    });
  } catch {
    return null;
  }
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
