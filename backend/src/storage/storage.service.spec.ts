import { mkdtempSync, readFileSync, rmSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { StorageService, assertKey } from "./storage.service";

const FILE = "1752900000000-a1b2c3d4e5f6.png";
const S3_ENV = {
  STORAGE_DRIVER: "s3",
  S3_ENDPOINT: "https://acc.r2.cloudflarestorage.com",
  S3_ACCESS_KEY_ID: "AK",
  S3_SECRET_ACCESS_KEY: "SK",
  S3_PUBLIC_BUCKET: "montra-public",
  S3_PRIVATE_BUCKET: "montra-private",
  STORAGE_PUBLIC_URL: "https://media.montralift.com",
};

describe("StorageService", () => {
  const OLD_ENV = { ...process.env };
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "montra-storage-"));
    // Storage roots are relative to the working directory.
    jest.spyOn(process, "cwd").mockReturnValue(dir);
  });
  afterEach(() => {
    jest.restoreAllMocks();
    rmSync(dir, { recursive: true, force: true });
    process.env = { ...OLD_ENV };
  });

  it("only accepts our own key shapes", () => {
    expect(() => assertKey(`uploads/${FILE}`)).not.toThrow();
    expect(() => assertKey(`uploads/voice/1752900000000-a1b2c3d4e5f6.webm`)).not.toThrow();
    expect(() => assertKey(`receipts/${FILE}`)).not.toThrow();
    for (const bad of ["../etc/passwd", "uploads/../x.png", "uploads/a b.png", "/uploads/x.png", "other/1-a.png"]) {
      expect(() => assertKey(bad)).toThrow();
    }
  });

  describe("local driver", () => {
    it("writes public files under ./uploads and private ones under ./private-uploads", async () => {
      process.env.STORAGE_DRIVER = "local";
      process.env.BACKEND_URL = "https://api.montralift.com";
      const s = new StorageService();
      const url = await s.put(`uploads/${FILE}`, Buffer.from("pub"), "image/png", "public");
      expect(url).toBe(`https://api.montralift.com/uploads/${FILE}`);
      expect(readFileSync(join(dir, "uploads", FILE), "utf8")).toBe("pub");

      expect(await s.put(`receipts/${FILE}`, Buffer.from("priv"), "image/png", "private")).toBeNull();
      expect(readFileSync(join(dir, "private-uploads", "receipts", FILE), "utf8")).toBe("priv");
      expect(await s.exists(`receipts/${FILE}`, "private")).toBe(true);

      const f = await s.privateFile(`receipts/${FILE}`, "image/png");
      expect(f).toEqual({ kind: "local", path: join(dir, "private-uploads", "receipts", FILE) });

      await s.delete(`receipts/${FILE}`, "private");
      await s.delete(`receipts/${FILE}`, "private"); // already gone: fine
      expect(await s.exists(`receipts/${FILE}`, "private")).toBe(false);
    });
  });

  describe("s3 driver", () => {
    it("refuses to boot half-configured", () => {
      process.env.STORAGE_DRIVER = "s3";
      expect(() => new StorageService()).toThrow(/missing/);
    });

    it("PUTs signed requests to the right bucket with long caching for public files", async () => {
      Object.assign(process.env, S3_ENV);
      const s = new StorageService();
      const calls: Array<[string, RequestInit]> = [];
      s.fetchImpl = (async (url: string, init: RequestInit) => {
        calls.push([url, init]);
        return new Response(null, { status: 200 });
      }) as unknown as typeof fetch;

      const url = await s.put(`uploads/${FILE}`, Buffer.from("x"), "image/png", "public");
      expect(url).toBe(`https://media.montralift.com/uploads/${FILE}`);
      const [target, init] = calls[0];
      expect(target).toBe(`https://acc.r2.cloudflarestorage.com/montra-public/uploads/${FILE}`);
      const headers = init.headers as Record<string, string>;
      expect(init.method).toBe("PUT");
      expect(headers["cache-control"]).toBe("public, max-age=31536000, immutable");
      expect(headers["content-type"]).toBe("image/png");
      expect(headers.authorization).toMatch(/^AWS4-HMAC-SHA256 Credential=AK\/\d{8}\/auto\/s3\/aws4_request/);

      await s.put(`verification/${FILE}`, Buffer.from("x"), "image/png", "private");
      expect(calls[1][0]).toBe(`https://acc.r2.cloudflarestorage.com/montra-private/verification/${FILE}`);
      expect((calls[1][1].headers as Record<string, string>)["cache-control"]).toBe("private, no-store");
    });

    it("treats 404 as absent and as already deleted", async () => {
      Object.assign(process.env, S3_ENV);
      const s = new StorageService();
      s.fetchImpl = (async () => new Response(null, { status: 404 })) as unknown as typeof fetch;
      expect(await s.exists(`receipts/${FILE}`, "private")).toBe(false);
      await expect(s.delete(`receipts/${FILE}`, "private")).resolves.toBeUndefined();
    });

    it("throws when the store rejects an upload", async () => {
      Object.assign(process.env, S3_ENV);
      const s = new StorageService();
      s.fetchImpl = (async () => new Response("denied", { status: 403 })) as unknown as typeof fetch;
      await expect(s.put(`uploads/${FILE}`, Buffer.from("x"), "image/png", "public")).rejects.toThrow(/403/);
    });

    it("maps legacy /uploads paths to the CDN and refuses traversal", () => {
      Object.assign(process.env, S3_ENV);
      const s = new StorageService();
      expect(s.legacyPublicUrl("/old-name.jpg")).toBe("https://media.montralift.com/uploads/old-name.jpg");
      expect(s.legacyPublicUrl("/voice/1-a.webm")).toBe("https://media.montralift.com/uploads/voice/1-a.webm");
      expect(s.legacyPublicUrl("/../secret")).toBeNull();
      expect(s.legacyPublicUrl("/a b.jpg")).toBeNull();
    });
  });
});
