import { describe, expect, it } from "vitest";
import { parseFirstTouch } from "./capture";

const now = new Date("2026-12-09T10:00:00Z");

describe("parseFirstTouch", () => {
  it("returns null when the URL carries nothing", () => {
    expect(parseFirstTouch("", "/", "", now)).toBeNull();
    expect(parseFirstTouch("?page=2", "/", "", now)).toBeNull();
  });
  it("reads UTM, click ids and a QR / referral code", () => {
    const t = parseFirstTouch("?utm_source=facebook&utm_medium=cpc&utm_campaign=lifts&fbclid=IwAR0abcdef&qr=abcd2345&ref=fr1", "/l/request", "", now)!;
    expect(t).toMatchObject({ utmSource: "facebook", utmMedium: "cpc", utmCampaign: "lifts", fbclid: "IwAR0abcdef", qrCode: "ABCD2345", refCode: "FR1", landingPath: "/l/request" });
  });
  it("drops personal data from UTM values", () => {
    const t = parseFirstTouch("?utm_source=fb&utm_campaign=01001234567&utm_content=a@b.com", "/", "", now)!;
    expect(t.utmCampaign).toBeUndefined();
    expect(t.utmContent).toBeUndefined();
  });
  it("treats a search-engine referrer as organic", () => {
    expect(parseFirstTouch("", "/", "www.google.com", now)).toMatchObject({ utmSource: "google", utmMedium: "organic" });
    expect(parseFirstTouch("?utm_source=fb", "/", "www.google.com", now)).toMatchObject({ utmSource: "fb" });
  });
  it("reads a friend's code from an /invite/<CODE> link", () => {
    expect(parseFirstTouch("", "/invite/ab3k7mn", "", now)).toMatchObject({ refCode: "AB3K7MN", landingPath: "/invite/ab3k7mn" });
    expect(parseFirstTouch("", "/invite/x", "", now)).toBeNull();
  });
});
