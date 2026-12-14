import { describe, expect, it } from "vitest";
import { LIVE_POLL_MS, pollMs } from "./use-job-events";

describe("pollMs", () => {
  it("keeps the page's own interval while the socket is down", () => {
    expect(pollMs(false, 5_000)).toBe(5_000);
  });
  it("slows polling to 30 s while the socket is connected", () => {
    expect(pollMs(true, 5_000)).toBe(LIVE_POLL_MS);
    expect(pollMs(true, 60_000)).toBe(60_000);
  });
});
