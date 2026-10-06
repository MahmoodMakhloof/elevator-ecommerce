import { describe, expect, it, vi } from "vitest";
import type { LoyaltyProfile } from "@/lib/types";
import { loadLoyaltyFor } from "./load";

const profile = { enabled: true } as LoyaltyProfile;

describe("loadLoyaltyFor", () => {
  it.each([null, undefined, ""])("never calls the guarded endpoint without a user (%s)", async (userId) => {
    const fetchProfile = vi.fn(async () => profile);
    await expect(loadLoyaltyFor(userId, fetchProfile)).resolves.toBeNull();
    expect(fetchProfile).not.toHaveBeenCalled();
  });

  it("fetches the profile for a signed-in user", async () => {
    const fetchProfile = vi.fn(async () => profile);
    await expect(loadLoyaltyFor("u1", fetchProfile)).resolves.toBe(profile);
    expect(fetchProfile).toHaveBeenCalledTimes(1);
  });

  it("resolves to null when the request fails", async () => {
    const fetchProfile = vi.fn(async () => {
      throw new Error("403");
    });
    await expect(loadLoyaltyFor("u1", fetchProfile)).resolves.toBeNull();
  });
});
