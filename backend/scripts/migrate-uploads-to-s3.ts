/**
 * Copies files from this server's disk to the object store (Cloudflare R2 or
 * any S3-compatible service), keeping their paths, so URLs keep working:
 *
 *   ./uploads/<path>                  → public bucket   uploads/<path>   (incl. uploads/voice/)
 *   ./private-uploads/<dir>/<path>    → private bucket  <dir>/<path>
 *
 * <dir> is every entry of PRIVATE_STORAGE_DIRS in src/storage/storage.service.ts
 * (receipts, verification, tenders, market-files): the same list the service
 * writes, so the two cannot drift apart (see src/storage/storage-migration.ts).
 *
 * Idempotent: files already in the bucket (same size) are skipped, so it can
 * run again after a failure or just before switching STORAGE_DRIVER=s3.
 * Local files are never deleted; remove them yourself once the site works.
 *
 * Built into the production image as dist/scripts/migrate-uploads-to-s3.js
 * (tsconfig.json compiles scripts/ too; ts-node is not in the image):
 *
 *   docker compose exec -T backend npm run -s storage:migrate -- --dry-run
 *   docker compose exec -T backend npm run -s storage:migrate
 *
 * The "Storage migration" workflow (.github/workflows/storage-migrate.yml) runs it for you.
 * Needs the S3_* and STORAGE_PUBLIC_URL variables (STORAGE_DRIVER may still be "local").
 * Prints keys and counts only, never a credential.
 */
import { readFile, stat } from "fs/promises";
import { readStorageConfig } from "../src/storage/storage.service";
import { contentTypeFor, planMigration } from "../src/storage/storage-migration";
import { EMPTY_SHA256, payloadHash, rfc3986, signRequest } from "../src/storage/s3-signer";

const CONCURRENCY = 8;

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const cfg = readStorageConfig({ ...process.env, STORAGE_DRIVER: "s3" });
  for (const k of ["endpoint", "publicBucket", "privateBucket"] as const) {
    if (!cfg[k]) throw new Error(`Missing ${k} (S3_ENDPOINT, S3_PUBLIC_BUCKET, S3_PRIVATE_BUCKET)`);
  }
  if (!cfg.creds.accessKeyId || !cfg.creds.secretAccessKey) throw new Error("Missing S3_ACCESS_KEY_ID / S3_SECRET_ACCESS_KEY");

  const { jobs, unknownPrivate } = await planMigration(process.cwd(), cfg);
  for (const name of unknownPrivate) {
    console.warn(`WARNING: private-uploads/${name} is not a known private folder; NOT copied (see PRIVATE_STORAGE_DIRS)`);
  }
  const counts = new Map<string, number>();
  for (const j of jobs) {
    const dir = j.key.startsWith("uploads/voice/") ? "uploads/voice" : j.key.split("/")[0];
    counts.set(dir, (counts.get(dir) ?? 0) + 1);
  }
  console.log(`${jobs.length} file(s) found${dryRun ? " (dry run)" : ""}: ${[...counts].map(([d, n]) => `${d} ${n}`).join(", ") || "none"}`);

  let copied = 0, skipped = 0, failed = 0, bytes = 0;
  const run = async (job: (typeof jobs)[number]) => {
    const url = `${cfg.endpoint}/${job.bucket}/${job.key.split("/").map(rfc3986).join("/")}`;
    const size = (await stat(job.path)).size;
    const head = await fetch(url, { method: "HEAD", headers: signRequest({ method: "HEAD", url, payloadHash: EMPTY_SHA256, creds: cfg.creds }) });
    if (head.ok && Number(head.headers.get("content-length")) === size) {
      skipped++;
      return;
    }
    // 404 = not there yet. Anything else (403: wrong keys or bucket) is a failure,
    // so a dry run already proves the credentials work.
    if (!head.ok && head.status !== 404) {
      failed++;
      console.error(`FAILED ${job.key}: HEAD ${head.status}`);
      return;
    }
    if (dryRun) {
      console.log(`would copy ${job.key} (${size} B)`);
      copied++;
      return;
    }
    const body = await readFile(job.path);
    const headers = {
      "content-type": contentTypeFor(job.key),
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
  console.log(
    dryRun
      ? `dry run: ${copied} would be copied, ${skipped} already there, ${failed} failed`
      : `done: ${copied} copied (${(bytes / 1048576).toFixed(1)} MB), ${skipped} already there, ${failed} failed`,
  );
  if (failed) process.exitCode = 1;
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
