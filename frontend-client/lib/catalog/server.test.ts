import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { fetchBrandBySlug, fetchCategoryBySlug, fetchItemBySlug } from "./server";

const respond = (status: number, body: unknown = {}) =>
  vi.spyOn(globalThis, "fetch").mockResolvedValue(
    new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }),
  );

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("by-slug reads decide whether a page exists", () => {
  it("return null when the API says 404", async () => {
    respond(404);
    expect(await fetchBrandBySlug("nope")).toBeNull();
    expect(await fetchItemBySlug("nope")).toBeNull();
  });

  it.each([429, 500, 503])(
    "throw on %i instead of rendering a cacheable 404",
    async (status) => {
      // A busy answer is asked again first (lib/api/server.ts): the waits pass at once here.
      vi.useFakeTimers();
      respond(status);
      const reads = Promise.allSettled([fetchBrandBySlug("montanari"), fetchItemBySlug("x"), fetchCategoryBySlug("automatic-doors")]);
      await vi.runAllTimersAsync();
      expect((await reads).map((r) => r.status)).toEqual(["rejected", "rejected", "rejected"]);
    },
  );

  it("resolve a subcategory by slug", async () => {
    respond(200, [
      { id: "p", slug: "doors", name: "Doors", children: [{ id: "c", slug: "automatic-doors", name: "Auto" }] },
    ]);
    const cat = await fetchCategoryBySlug("automatic-doors");
    expect(cat?.id).toBe("c");
    expect(cat?.parent?.id).toBe("p");
  });

  it("network failures throw too", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("fetch failed"));
    await expect(fetchBrandBySlug("montanari")).rejects.toThrow("fetch failed");
  });
});
