/**
 * Copies files from this server's disk to the object store (Cloudflare R2 or
 * any S3-compatible service), keeping their paths, so URLs keep working:
 *
 *   ./uploads/<path>                    → public bucket   uploads/<path>
 *   ./private-uploads/receipts/<file>   → private bucket  receipts/<file>
 *   ./private-uploads/verification/<f>  → private bucket  verification/<f>
 *
 * Idempotent: files already in the bucket (same size) are skipped, so it can
 * run again after a failure or just before switching STORAGE_DRIVER=s3.
 * Local files are never deleted; remove them yourself once the site works.
 *
 *   npx ts-node scripts/migrate-uploads-to-s3.ts --dry-run
 *   npx ts-node scripts/migrate-uploads-to-s3.ts
 *
 * Needs the S3_* and STORAGE_PUBLIC_URL variables (STORAGE_DRIVER may still be "local").
 */
import { readdir, readFile, stat } from "fs/promises";
import { join, relative, sep } from "path";
import { readStorageConfig } from "../src/storage/storage.service";
import { EMPTY_SHA256, payloadHash, rfc3986, signRequest } from "../src/storage/s3-signer";

const TYPES: Record<string, string> = {
  jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif",
  webm: "audio/webm", ogg: "audio/ogg", m4a: "audio/mp4", mp3: "audio/mpeg", pdf: "application/pdf",
};
const CONCURRENCY = 8;

async function* walk(dir: string): AsyncGenerator<string> {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const e of entries) {
    const full = join(dir, e.name);
    if (e.isDirectory()) yield* walk(full);
    else if (e.isFile()) yield full;
  }
}

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const cfg = readStorageConfig({ ...process.env, STORAGE_DRIVER: "s3" });
  for (const k of ["endpoint", "publicBucket", "privateBucket"] as const) {
    if (!cfg[k]) throw new Error(`Missing ${k} (S3_ENDPOINT, S3_PUBLIC_BUCKET, S3_PRIVATE_BUCKET)`);
  }
  if (!cfg.creds.accessKeyId || !cfg.creds.secretAccessKey) throw new Error("Missing S3_ACCESS_KEY_ID / S3_SECRET_ACCESS_KEY");

  const jobs: Array<{ path: string; key: string; bucket: string; isPublic: boolean }> = [];
  const pub = join(process.cwd(), "uploads");
  for await (const f of walk(pub)) {
    jobs.push({ path: f, key: `uploads/${relative(pub, f).split(sep).join("/")}`, bucket: cfg.publicBucket, isPublic: true });
  }
  for (const sub of ["receipts", "verification"]) {
    const root = join(process.cwd(), "private-uploads", sub);
    for await (const f of walk(root)) {
      jobs.push({ path: f, key: `${sub}/${relative(root, f).split(sep).join("/")}`, bucket: cfg.privateBucket, isPublic: false });
    }
  }
  console.log(`${jobs.length} file(s) found${dryRun ? " (dry run)" : ""}`);

  let copied = 0, skipped = 0, failed = 0, bytes = 0;
  const run = async (job: (typeof jobs)[number]) => {
    const url = `${cfg.endpoint}/${job.bucket}/${job.key.split("/").map(rfc3986).join("/")}`;
    const size = (await stat(job.path)).size;
    const head = await fetch(url, { method: "HEAD", headers: signRequest({ method: "HEAD", url, payloadHash: EMPTY_SHA256, creds: cfg.creds }) });
    if (head.ok && Number(head.headers.get("content-length")) === size) {
      skipped++;
      return;
    }
    if (dryRun) {
      console.log(`would copy ${job.key} (${size} B)`);
      copied++;
      return;
    }
    const body = await readFile(job.path);
    const ext = job.key.slice(job.key.lastIndexOf(".") + 1).toLowerCase();
    const headers = {
      "content-type": TYPES[ext] ?? "application/octet-stream",
      "cache-control": job.isPublic ? "public, max-age=31536000, immutable" : "private, no-store",
    };
    const res = await fetch(url, {
      method: "PUT",
      headers: signRequest({ method: "PUT", url, headers, payloadHash: payloadHash(body), creds: cfg.creds }),
      body: new Uint8Array(body),
    });
    if (!res.ok) {
      failed++;
      console.error(`FAILED ${job.key}: ${res.status} ${(await res.text()).slice(0, 200)}`);
      return;
    }
    copied++;
    bytes += size;
  };

  for (let i = 0; i < jobs.length; i += CONCURRENCY) {
    await Promise.all(jobs.slice(i, i + CONCURRENCY).map((j) => run(j).catch((e) => { failed++; console.error(`FAILED ${j.key}: ${e.message}`); })));
    if ((i / CONCURRENCY) % 25 === 0) console.log(`… ${Math.min(i + CONCURRENCY, jobs.length)}/${jobs.length}`);
  }
  console.log(`done: ${copied} copied (${(bytes / 1048576).toFixed(1)} MB), ${skipped} already there, ${failed} failed`);
  if (failed) process.exitCode = 1;
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
