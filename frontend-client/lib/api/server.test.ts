import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { ApiError, fetchFromApi, nullIfNotFound } from "./server";
import { fetchFaultCode, fetchFaultBrands } from "../fault-codes/api";
import { fetchBlogPostBySlug, fetchBlogPosts } from "../blog/api";
import { fetchPublicTrader } from "../traders/server";
import { fetchPublicListing } from "../used/server";
import { fetchCompletedProject, fetchCompletedProjects, fetchGallery } from "../trust/server";

const ID = "50e859d5-c925-447f-a3bb-66afc787d2e2";
const answer = (status: number, body: unknown = {}) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
/** Runs the waits between tries at once. */
const quick = async <T,>(p: Promise<T>) => {
  const settled = p.then((v) => ({ v }), (e: unknown) => ({ e }));
  await vi.runAllTimersAsync();
  const r = await settled;
  if ("e" in r) throw r.e;
  return r.v;
};

beforeEach(() => vi.useFakeTimers());
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

describe("a busy API", () => {
  it("is asked again, past React's memory of the first answer", async () => {
    const f = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(answer(429)).mockResolvedValueOnce(answer(503)).mockResolvedValueOnce(answer(200, { ok: 1 }));
    expect(await quick(fetchFromApi("/x"))).toEqual({ ok: 1 });
    expect(f).toHaveBeenCalledTimes(3);
    expect(f.mock.calls[0][1]?.signal).toBeUndefined();
    expect(f.mock.calls[1][1]?.signal).toBeInstanceOf(AbortSignal);
    expect((f.mock.calls[2][1] as { next?: unknown }).next).toEqual({ revalidate: 60 });
  });
  it("is given up on after three tries; a refusal and a missing server at once", async () => {
    const f = vi.spyOn(globalThis, "fetch").mockImplementation(async () => answer(429));
    await expect(quick(fetchFromApi("/x"))).rejects.toMatchObject({ status: 429 });
    expect(f).toHaveBeenCalledTimes(3);
    f.mockClear().mockImplementation(async () => answer(404));
    await expect(quick(fetchFromApi("/x"))).rejects.toBeInstanceOf(ApiError);
    expect(f).toHaveBeenCalledTimes(1);
    f.mockClear().mockRejectedValue(new TypeError("fetch failed"));
    await expect(quick(fetchFromApi("/x"))).rejects.toThrow("fetch failed");
    expect(f).toHaveBeenCalledTimes(1);
  });
});

describe("«page not found»", () => {
  const pages: [string, () => Promise<unknown>][] = [
    ["a fault code", () => fetchFaultCode("kas", "2020", "09")],
    ["an article", () => fetchBlogPostBySlug("x")],
    ["a trader", () => fetchPublicTrader("x")],
    ["a used ad", () => fetchPublicListing(ID)],
    ["a project", () => fetchCompletedProject(ID)],
    ["any read", () => nullIfNotFound(fetchFromApi("/x"))],
  ];
  it.each(pages)("%s: only when the API says so", async (_, read) => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async () => answer(404));
    expect(await quick(read())).toBeNull();
  });
  it.each(pages)("%s: never because the API is busy or away", async (_, read) => {
    const f = vi.spyOn(globalThis, "fetch").mockImplementation(async () => answer(429));
    await expect(quick(read())).rejects.toMatchObject({ status: 429 });
    f.mockRejectedValue(new TypeError("fetch failed"));
    await expect(quick(read())).rejects.toThrow("fetch failed");
  });
  it("lists stay empty instead of breaking the page round them", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async () => answer(500));
    expect(await quick(fetchFaultBrands())).toEqual([]);
    expect((await quick(fetchBlogPosts())).items).toEqual([]);
    expect(await quick(fetchCompletedProjects())).toEqual([]);
    await expect(quick(fetchGallery())).rejects.toMatchObject({ status: 500 });
    vi.stubEnv("NEXT_PHASE", "phase-production-build");
    expect(await quick(fetchGallery())).toEqual([]);
    vi.unstubAllEnvs();
  });
});
