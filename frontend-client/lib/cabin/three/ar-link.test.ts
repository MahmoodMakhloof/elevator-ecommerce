import { describe, expect, it, vi } from "vitest";
import { arLink, arPlatform, arRoute, quickLookHref, wantsAr, withTimeout } from "./ar-link";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const IPAD_DESKTOP_UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15";
const PIXEL = "Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36";
const DESKTOP = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";

describe("AR platform", () => {
  it("sends Quick Look devices to USDZ", () => {
    expect(arPlatform({ userAgent: DESKTOP, maxTouchPoints: 0, quickLook: true })).toBe("ios");
    expect(arPlatform({ userAgent: IPHONE, maxTouchPoints: 5, quickLook: false })).toBe("ios");
    expect(arPlatform({ userAgent: IPAD_DESKTOP_UA, maxTouchPoints: 5, quickLook: false })).toBe("ios");
  });

  it("sends Android to WebXR and the rest to the QR hand-off", () => {
    expect(arPlatform({ userAgent: PIXEL, maxTouchPoints: 5, quickLook: false })).toBe("android");
    expect(arPlatform({ userAgent: DESKTOP, maxTouchPoints: 0, quickLook: false })).toBe("desktop");
    expect(arPlatform({ userAgent: IPAD_DESKTOP_UA, maxTouchPoints: 0, quickLook: false })).toBe("desktop");
  });
});

describe("AR links", () => {
  it("adds ar=1 to a shared link, keeping its other parameters", () => {
    expect(arLink("https://montralift.com/studio/shared/abc")).toBe("https://montralift.com/studio/shared/abc?ar=1");
    expect(arLink("https://montralift.com/studio/shared/abc?lang=ar#top")).toBe(
      "https://montralift.com/studio/shared/abc?lang=ar&ar=1",
    );
    expect(arLink("https://x.test/s/abc?ar=0")).toBe("https://x.test/s/abc?ar=1");
  });

  it("resolves a relative link against the origin", () => {
    expect(arLink("/studio/shared/t%C3%A9", "http://localhost:3017")).toBe("http://localhost:3017/studio/shared/t%C3%A9?ar=1");
  });

  it("reads the flag back", () => {
    expect(wantsAr("?ar=1")).toBe(true);
    expect(wantsAr("?x=2&ar=1")).toBe(true);
    expect(wantsAr("?ar=0")).toBe(false);
    expect(wantsAr("")).toBe(false);
  });

  it("pins Quick Look to real size", () => {
    expect(quickLookHref("blob:https://x/1")).toBe("blob:https://x/1#allowsContentScaling=0");
  });
});

describe("AR route", () => {
  it("serves each device the AR it can start", () => {
    expect(arRoute("ios", false)).toBe("quick-look");
    expect(arRoute("android", false)).toBe("viewer");
    expect(arRoute("desktop", false)).toBe("qr");
  });

  it("inside the Montra app's WebView hands the design to the phone's browser", () => {
    expect(arRoute("ios", true)).toBe("browser");
    expect(arRoute("android", true)).toBe("browser");
    // A tablet/desktop-class device in the app still gets the QR hand-off.
    expect(arRoute("desktop", true)).toBe("qr");
  });
});

describe("withTimeout", () => {
  it("passes a quick answer through and leaves no timer behind", async () => {
    vi.useFakeTimers();
    try {
      await expect(withTimeout(Promise.resolve(7), 1000)).resolves.toBe(7);
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it("rejects work that never settles once the time is up", async () => {
    vi.useFakeTimers();
    try {
      const pending = withTimeout(new Promise(() => {}), 1000);
      const check = expect(pending).rejects.toThrow("timeout");
      await vi.advanceTimersByTimeAsync(1000);
      await check;
    } finally {
      vi.useRealTimers();
    }
  });
});
