import { chmodSync, existsSync, mkdirSync, mkdtempSync, rmSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { STORAGE_PROBE_KEY, StorageService, assertKey } from "./storage.service";
import { isStorageRequired } from "../health/readiness.service";

const S3_ENV = {
  STORAGE_DRIVER: "s3",
  S3_ENDPOINT: "https://acc.r2.cloudflarestorage.com",
  S3_ACCESS_KEY_ID: "AK",
  S3_SECRET_ACCESS_KEY: "SK",
  S3_PUBLIC_BUCKET: "montra-public",
  S3_PRIVATE_BUCKET: "montra-private",
  STORAGE_PUBLIC_URL: "https://media.montralift.com",
};

function withEnv<T>(env: Record<string, string>, fn: () => Promise<T>): Promise<T> {
  const saved = { ...process.env };
  Object.assign(process.env, env);
  return fn().finally(() => {
    process.env = saved;
  });
}

describe("StorageService.probe (readiness)", () => {
  it("the probe key is a valid key shape", () => {
    expect(() => assertKey(STORAGE_PROBE_KEY)).not.toThrow();
  });

  it("local: creates the roots and passes when writable", async () => {
    const dir = mkdtempSync(join(tmpdir(), "montra-probe-"));
    try {
      await withEnv({ STORAGE_DRIVER: "local" }, async () => {
        const s = new StorageService();
        (s as any).config.publicRoot = dir;
        (s as any).config.privateRoot = join(dir, "private-uploads");
        await s.probe();
        expect(existsSync(join(dir, "uploads"))).toBe(true);
        expect(existsSync(join(dir, "private-uploads"))).toBe(true);
      });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("local: fails when a root is not writable", async () => {
    if (process.getuid && process.getuid() === 0) return; // root ignores permissions
    const dir = mkdtempSync(join(tmpdir(), "montra-probe-"));
    try {
      chmodSync(dir, 0o500);
      await withEnv({ STORAGE_DRIVER: "local" }, async () => {
        const s = new StorageService();
        (s as any).config.publicRoot = dir;
        (s as any).config.privateRoot = join(dir, "private-uploads");
        await expect(s.probe()).rejects.toThrow();
      });
    } finally {
      chmodSync(dir, 0o700);
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("local: fails when an existing sub-folder (voice notes) is not writable", async () => {
    if (process.getuid && process.getuid() === 0) return; // root ignores permissions
    const dir = mkdtempSync(join(tmpdir(), "montra-probe-"));
    const voice = join(dir, "uploads", "voice");
    try {
      mkdirSync(voice, { recursive: true });
      chmodSync(voice, 0o500);
      await withEnv({ STORAGE_DRIVER: "local" }, async () => {
        const s = new StorageService();
        (s as any).config.publicRoot = dir;
        (s as any).config.privateRoot = join(dir, "private-uploads");
        await expect(s.probe()).rejects.toThrow();
      });
    } finally {
      chmodSync(voice, 0o700);
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("s3: HEAD of the probe key in both buckets; 404 is healthy, 403 is not", async () => {
    await withEnv(S3_ENV, async () => {
      const s = new StorageService();
      const urls: string[] = [];
      s.fetchImpl = (async (url: string, init: RequestInit) => {
        urls.push(`${init.method} ${url}`);
        return new Response(null, { status: 404 });
      }) as unknown as typeof fetch;
      await s.probe();
      expect(urls.sort()).toEqual([
        `HEAD https://acc.r2.cloudflarestorage.com/montra-private/${STORAGE_PROBE_KEY}`,
        `HEAD https://acc.r2.cloudflarestorage.com/montra-public/${STORAGE_PROBE_KEY}`,
      ]);
      s.fetchImpl = (async () => new Response(null, { status: 403 })) as unknown as typeof fetch;
      await expect(s.probe()).rejects.toThrow();
    });
  });

  it("storage is required unless READINESS_STORAGE_REQUIRED=false", () => {
    expect(isStorageRequired({} as NodeJS.ProcessEnv)).toBe(true);
    expect(isStorageRequired({ READINESS_STORAGE_REQUIRED: "false" } as NodeJS.ProcessEnv)).toBe(false);
    expect(isStorageRequired({ READINESS_STORAGE_REQUIRED: "true" } as NodeJS.ProcessEnv)).toBe(true);
  });
});
