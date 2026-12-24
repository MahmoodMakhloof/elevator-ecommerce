import { Injectable, Logger } from "@nestjs/common";
import { access, mkdir, readFile, stat, unlink, writeFile } from "fs/promises";
import { constants as fsConstants } from "fs";
import { dirname, join, normalize, sep } from "path";
import { S3Credentials, payloadHash, presignUrl, signRequest, EMPTY_SHA256 } from "./s3-signer";

/**
 * Where uploaded files live.
 *
 *   STORAGE_DRIVER=local  (default) files on this server's disk, as before:
 *                         public under ./uploads (served at /uploads), private
 *                         under ./private-uploads.
 *   STORAGE_DRIVER=s3     an S3-compatible object store (Cloudflare R2): a
 *                         public bucket behind a CDN domain and a private
 *                         bucket reached only through short-lived signed links.
 *
 * Keys mirror the historical paths, so a URL keeps its shape across drivers:
 *   public   uploads/<file>, uploads/voice/<file>
 *   private  receipts/, verification/, tenders/, market-files/, studio/ <file>
 *            (PRIVATE_STORAGE_DIRS)
 */

export type Visibility = "public" | "private";

export interface StorageConfig {
  driver: "local" | "s3";
  /** Local roots. */
  publicRoot: string;
  privateRoot: string;
  /** S3/R2. */
  endpoint: string;
  creds: S3Credentials;
  publicBucket: string;
  privateBucket: string;
  /** CDN/custom domain that serves the public bucket, e.g. https://media.montralift.com */
  publicBaseUrl: string;
}

const trimSlash = (s: string) => s.replace(/\/+$/, "");

export function readStorageConfig(env: NodeJS.ProcessEnv = process.env): StorageConfig {
  const driver = String(env.STORAGE_DRIVER || "local").toLowerCase() === "s3" ? "s3" : "local";
  return {
    driver,
    publicRoot: process.cwd(),
    privateRoot: join(process.cwd(), "private-uploads"),
    endpoint: trimSlash(env.S3_ENDPOINT || ""),
    creds: {
      accessKeyId: env.S3_ACCESS_KEY_ID || "",
      secretAccessKey: env.S3_SECRET_ACCESS_KEY || "",
      region: env.S3_REGION || "auto",
    },
    publicBucket: env.S3_PUBLIC_BUCKET || "",
    privateBucket: env.S3_PRIVATE_BUCKET || "",
    publicBaseUrl: trimSlash(env.STORAGE_PUBLIC_URL || ""),
  };
}

/**
 * The folders (key prefixes) this service writes. The ONE list for the key
 * check below, the readiness probe and scripts/migrate-uploads-to-s3.ts:
 * a new folder added here is validated, probed and migrated everywhere.
 *   public   under ./uploads locally, in the public bucket on S3
 *   private  under ./private-uploads locally, in the private bucket on S3
 */
export const PUBLIC_STORAGE_DIRS = ["uploads", "uploads/voice"] as const;
export const PRIVATE_STORAGE_DIRS = ["receipts", "verification", "tenders", "market-files", "whatsapp-media", "studio"] as const;

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Only our own key shapes: no "..", no absolute paths, no odd characters. */
const KEY = new RegExp(
  `^(${[...PUBLIC_STORAGE_DIRS, ...PRIVATE_STORAGE_DIRS].map(escapeRe).join("|")})/[0-9]+-[a-f0-9]+\\.[a-z0-9]{2,5}$`,
);

export function assertKey(key: string): void {
  if (!KEY.test(key)) throw new Error(`Refusing storage key ${JSON.stringify(key)}`);
}

/** Folders the local driver writes into (beside the two roots). */
export const LOCAL_SUBDIRS: Array<[Visibility, string]> = [
  ...PUBLIC_STORAGE_DIRS.filter((d) => d !== "uploads").map((d): [Visibility, string] => ["public", d]),
  ...PRIVATE_STORAGE_DIRS.map((d): [Visibility, string] => ["private", d]),
];

/** A key of the right shape that is never written: HEAD on it answers 404 when the bucket is reachable. */
export const STORAGE_PROBE_KEY = "uploads/0-0.txt";

/** Public objects have random names and never change: cache forever. */
const PUBLIC_CACHE = "public, max-age=31536000, immutable";
const TIMEOUT_MS = 30_000;
/** Lifetime of a signed link to a private file (an admin opening an ID card). */
export const PRIVATE_LINK_SECONDS = 300;

export type PrivateFile = { kind: "local"; path: string } | { kind: "redirect"; url: string };

@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);
  readonly config: StorageConfig;
  /** Overridable in tests. */
  fetchImpl: typeof fetch = (input, init) => fetch(input, init);

  constructor() {
    this.config = readStorageConfig();
    if (this.config.driver === "s3") {
      const missing = (["endpoint", "publicBucket", "privateBucket", "publicBaseUrl"] as const).filter((k) => !this.config[k]);
      if (!this.config.creds.accessKeyId || !this.config.creds.secretAccessKey) missing.push("credentials" as never);
      if (missing.length) {
        // Loud at boot, not at the first customer upload.
        throw new Error(`STORAGE_DRIVER=s3 but missing: ${missing.join(", ")} (see backend/.env.example)`);
      }
    }
  }

  get driver() {
    return this.config.driver;
  }

  private localPath(key: string, visibility: Visibility): string {
    assertKey(key);
    const root = visibility === "public" ? this.config.publicRoot : this.config.privateRoot;
    const full = normalize(join(root, key));
    if (!full.startsWith(normalize(root) + sep)) throw new Error("Path escapes the storage root");
    return full;
  }

  private objectUrl(key: string, visibility: Visibility): string {
    assertKey(key);
    const bucket = visibility === "public" ? this.config.publicBucket : this.config.privateBucket;
    return `${this.config.endpoint}/${bucket}/${key}`;
  }

  private async s3(method: string, url: string, body?: Buffer, headers: Record<string, string> = {}) {
    const signed = signRequest({
      method,
      url,
      headers,
      payloadHash: body ? payloadHash(body) : EMPTY_SHA256,
      creds: this.config.creds,
    });
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      return await this.fetchImpl(url, {
        method,
        headers: signed,
        body: body ? new Uint8Array(body) : undefined,
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  }

  /** Stores a file; returns its public URL (public) or nothing (private). */
  async put(key: string, body: Buffer, contentType: string, visibility: Visibility): Promise<string | null> {
    if (this.config.driver === "local") {
      const path = this.localPath(key, visibility);
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, body);
    } else {
      const res = await this.s3("PUT", this.objectUrl(key, visibility), body, {
        "content-type": contentType,
        "cache-control": visibility === "public" ? PUBLIC_CACHE : "private, no-store",
      });
      if (!res.ok) {
        const text = await res.text().catch(() => "");
        throw new Error(`Storage PUT ${key} → ${res.status} ${text.slice(0, 200)}`);
      }
    }
    return visibility === "public" ? this.publicUrl(key) : null;
  }

  /** Removes a file; a file that is already gone is not an error. */
  async delete(key: string, visibility: Visibility): Promise<void> {
    if (this.config.driver === "local") {
      await unlink(this.localPath(key, visibility)).catch((err: NodeJS.ErrnoException) => {
        if (err.code !== "ENOENT") throw err;
      });
      return;
    }
    const res = await this.s3("DELETE", this.objectUrl(key, visibility));
    if (!res.ok && res.status !== 404) throw new Error(`Storage DELETE ${key} → ${res.status}`);
  }

  /** The bytes of a private file (server-side copies, e.g. a WhatsApp photo into a customer's request); null when it is gone. */
  async getPrivate(key: string): Promise<Buffer | null> {
    if (this.config.driver === "local") {
      return readFile(this.localPath(key, "private")).catch((err: NodeJS.ErrnoException) => {
        if (err.code === "ENOENT") return null;
        throw err;
      });
    }
    const res = await this.s3("GET", this.objectUrl(key, "private"));
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`Storage GET ${key} → ${res.status}`);
    return Buffer.from(await res.arrayBuffer());
  }

  async exists(key: string, visibility: Visibility): Promise<boolean> {
    if (this.config.driver === "local") {
      return stat(this.localPath(key, visibility)).then(
        (s) => s.isFile(),
        () => false,
      );
    }
    const res = await this.s3("HEAD", this.objectUrl(key, visibility));
    if (res.status === 404) return false;
    if (!res.ok) throw new Error(`Storage HEAD ${key} → ${res.status}`);
    return true;
  }

  publicUrl(key: string): string {
    assertKey(key);
    if (this.config.driver === "s3") return `${this.config.publicBaseUrl}/${key}`;
    // The API host serves ./uploads (read per call: the deploy sets BACKEND_URL).
    return `${trimSlash(process.env.BACKEND_URL || `http://localhost:${process.env.PORT || 4422}`)}/${key}`;
  }

  /**
   * How to hand a private file to a caller already authorised for it: a path
   * to stream (local), or a signed link valid for a few minutes (S3), which
   * the browser follows with a redirect.
   */
  async privateFile(key: string, contentType: string): Promise<PrivateFile> {
    if (this.config.driver === "local") return { kind: "local", path: this.localPath(key, "private") };
    return {
      kind: "redirect",
      url: presignUrl({
        url: this.objectUrl(key, "private"),
        expiresSeconds: PRIVATE_LINK_SECONDS,
        creds: this.config.creds,
        query: { "response-content-type": contentType, "response-cache-control": "private, no-store" },
      }),
    };
  }

  /**
   * Readiness probe (health/readiness): can this instance store files right now?
   *  - local: both roots exist (created like put() would) and are writable;
   *  - s3: a signed HEAD of a fixed, never-written key in each bucket answers
   *    200/404 (reachable, credentials accepted). 401/403/5xx/timeouts throw.
   * Writes nothing to the object store. Throws on failure; the caller maps it
   * to a fixed message (no endpoint or bucket names leave the server).
   */
  async probe(): Promise<void> {
    if (this.config.driver === "local") {
      for (const dir of [join(this.config.publicRoot, "uploads"), this.config.privateRoot]) {
        await mkdir(dir, { recursive: true });
        await access(dir, fsConstants.W_OK);
      }
      // Sub-folders made by an older root-running image stay root-owned even
      // after the roots are fixed: voice notes, receipts, documents… then fail
      // with EPERM (a 500) while images still work. Check the ones that exist.
      for (const dir of LOCAL_SUBDIRS.map(([vis, sub]) => join(vis === "public" ? this.config.publicRoot : this.config.privateRoot, sub))) {
        const exists = await stat(dir).then((st) => st.isDirectory(), () => false);
        if (exists) await access(dir, fsConstants.W_OK);
      }
      return;
    }
    await Promise.all([this.exists(STORAGE_PROBE_KEY, "private"), this.exists(STORAGE_PROBE_KEY, "public")]);
  }

  /**
   * Where an old "/uploads/<rest>" URL now lives, for the legacy redirect once
   * files moved to the object store. Null when the path is not one of ours.
   */
  legacyPublicUrl(rest: string): string | null {
    const clean = rest.replace(/^\/+/, "");
    // Older files predate the random-name scheme: allow any plain relative path.
    if (!clean || clean.includes("..") || !/^[A-Za-z0-9._\-/]+$/.test(clean)) return null;
    return `${this.config.publicBaseUrl}/uploads/${clean}`;
  }
}
