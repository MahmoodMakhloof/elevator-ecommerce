import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

/**
 * Only one job: send the legacy `/items?category=<uuid>` and
 * `/items?subcategory=<uuid>` browse URLs to their category landing page with
 * a 301.
 *
 * Search Console showed more than twenty of those query URLs collecting
 * impressions while canonicalising to the bare `/items`, so whatever they
 * earned went to the generic catalogue instead of the category page that
 * should rank. A URL with other filters (search, page) is a real browse state
 * and is left alone.
 *
 * No route gating happens here, on purpose: the session cookie is host-only
 * to api.montralift.com and never reaches this host (see the auth guards).
 */
const API_BASE =
  process.env.API_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:4422/api/v1";

type CategoryNode = { id: string; slug?: string | null; children?: CategoryNode[] };

async function slugForCategory(id: string): Promise<string | null> {
  try {
    const res = await fetch(`${API_BASE}/categories`, { next: { revalidate: 3600 } });
    if (!res.ok) return null;
    const roots = (await res.json()) as CategoryNode[];
    const stack = Array.isArray(roots) ? [...roots] : [];
    while (stack.length) {
      const node = stack.pop()!;
      if (node.id === id) return node.slug || null;
      if (node.children?.length) stack.push(...node.children);
    }
    return null;
  } catch {
    return null;
  }
}

export async function proxy(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const categoryId = params.get("subcategory") || params.get("category");
  const onlyCategory = [...params.keys()].every((k) => k === "category" || k === "subcategory");
  if (!categoryId || !onlyCategory) return NextResponse.next();

  const slug = await slugForCategory(categoryId);
  if (!slug) return NextResponse.next();

  const target = request.nextUrl.clone();
  target.pathname = `/categories/${encodeURIComponent(slug)}`;
  target.search = "";
  return NextResponse.redirect(target, 301);
}

export const config = {
  matcher: ["/items"],
};
