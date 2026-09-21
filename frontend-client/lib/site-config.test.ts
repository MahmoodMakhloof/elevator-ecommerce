import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { externalHref, whatsappHref, getSiteConfig } from "./site-config";

describe("whatsappHref", () => {
  it("strips everything wa.me rejects", () => {
    expect(whatsappHref("+20 101 618 0477")).toBe("https://wa.me/201016180477");
    expect(whatsappHref("(201) 016-180477")).toBe("https://wa.me/201016180477");
  });

  it("returns null when no number is configured, so the button disappears", () => {
    expect(whatsappHref(undefined)).toBeNull();
    expect(whatsappHref("")).toBeNull();
    expect(whatsappHref("   ")).toBeNull();
  });

  it("encodes the prefilled message", () => {
    expect(whatsappHref("201016180477", "مرحبا")).toBe(
      `https://wa.me/201016180477?text=${encodeURIComponent("مرحبا")}`,
    );
  });
});

describe("externalHref", () => {
  it("adds a scheme to a bare domain", () => {
    expect(externalHref("tiktok.com/@montralift")).toBe(
      "https://tiktok.com/@montralift",
    );
  });

  it("leaves a full url alone", () => {
    expect(externalHref("https://facebook.com/montralift")).toBe(
      "https://facebook.com/montralift",
    );
    expect(externalHref("http://example.com")).toBe("http://example.com");
  });

  it("returns null for an unset link", () => {
    expect(externalHref(undefined)).toBeNull();
    expect(externalHref("  ")).toBeNull();
  });
});

describe("getSiteConfig", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    vi.stubEnv("API_URL", "http://api.test/api/v1");
  });

  afterEach(() => {
    global.fetch = originalFetch;
    vi.unstubAllEnvs();
  });

  it("falls back to seeded contact details when the API is down", async () => {
    global.fetch = vi.fn(async () => {
      throw new Error("ECONNREFUSED");
    }) as unknown as typeof fetch;

    const config = await getSiteConfig();

    // A footer with no phone number is worse than a slightly stale one.
    expect(config.contact.phonePrimary).toBeTruthy();
    expect(config.contact.whatsapp).toBeTruthy();
    expect(config.social).toEqual({});
  });

  it("does not invent social links the admin has not set", async () => {
    global.fetch = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        contact: { phonePrimary: "+20 100 000 0000" },
        social: { facebook: "https://facebook.com/montralift" },
      }),
    })) as unknown as typeof fetch;

    const config = await getSiteConfig();

    expect(config.contact.phonePrimary).toBe("+20 100 000 0000");
    expect(config.social.facebook).toBe("https://facebook.com/montralift");
    expect(config.social.tiktok).toBeUndefined();
  });

  it("passes the services group through", async () => {
    global.fetch = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        services: { feeRepair: "650", depositPercent: "30" },
      }),
    })) as unknown as typeof fetch;

    const config = await getSiteConfig();

    expect(config.services.feeRepair).toBe("650");
    expect(config.services.depositPercent).toBe("30");
  });

  it("gives an empty services group when the API is down", async () => {
    global.fetch = vi.fn(async () => {
      throw new Error("ECONNREFUSED");
    }) as unknown as typeof fetch;

    expect((await getSiteConfig()).services).toEqual({});
  });
});
