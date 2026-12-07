import { readdir } from "fs/promises";
import { join, relative, sep } from "path";
import { PRIVATE_STORAGE_DIRS } from "./storage.service";

/**
 * What scripts/migrate-uploads-to-s3.ts copies, worked out from the disk
 * (pure enough to test against a temp folder; the script does the network part).
 *
 *   <cwd>/uploads/**                      → public bucket   uploads/**   (incl. uploads/voice/)
 *   <cwd>/private-uploads/<dir>/**        → private bucket  <dir>/**     for every PRIVATE_STORAGE_DIRS entry
 *
 * Anything else found directly under private-uploads/ is reported, not copied,
 * so a folder the code no longer writes (or a stray file) is never silently left behind.
 */

export interface MigrationJob {
  /** Absolute path on disk. */
  path: string;
  /** Object key (same as the old relative path, "/" separated). */
  key: string;
  bucket: string;
  isPublic: boolean;
}

export interface MigrationPlan {
  jobs: MigrationJob[];
  /** Entries directly under private-uploads/ that are not a known private folder. */
  unknownPrivate: string[];
}

const CONTENT_TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  webm: "audio/webm",
  ogg: "audio/ogg",
  m4a: "audio/mp4",
  mp3: "audio/mpeg",
  wav: "audio/wav",
  aac: "audio/aac",
  "3gp": "audio/3gpp",
  pdf: "application/pdf",
  csv: "text/csv",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

export function contentTypeFor(key: string): string {
  const dot = key.lastIndexOf(".");
  if (dot < 0 || dot < key.lastIndexOf("/")) return "application/octet-stream";
  return CONTENT_TYPES[key.slice(dot + 1).toLowerCase()] ?? "application/octet-stream";
}

/** Files under dir (recursive), dot-files skipped. A missing dir yields nothing. */
export async function* walkFiles(dir: string): AsyncGenerator<string> {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return;
  }
  entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  for (const e of entries) {
    if (e.name.startsWith(".")) continue;
    const full = join(dir, e.name);
    if (e.isDirectory()) yield* walkFiles(full);
    else if (e.isFile()) yield full;
  }
}

const toKey = (root: string, file: string) => relative(root, file).split(sep).join("/");

export async function planMigration(cwd: string, buckets: { publicBucket: string; privateBucket: string }): Promise<MigrationPlan> {
  const jobs: MigrationJob[] = [];
  const pub = join(cwd, "uploads");
  for await (const f of walkFiles(pub)) {
    jobs.push({ path: f, key: `uploads/${toKey(pub, f)}`, bucket: buckets.publicBucket, isPublic: true });
  }
  const privRoot = join(cwd, "private-uploads");
  for (const dir of PRIVATE_STORAGE_DIRS) {
    const root = join(privRoot, dir);
    for await (const f of walkFiles(root)) {
      jobs.push({ path: f, key: `${dir}/${toKey(root, f)}`, bucket: buckets.privateBucket, isPublic: false });
    }
  }
  const known = new Set<string>(PRIVATE_STORAGE_DIRS);
  const unknownPrivate = (await readdir(privRoot).catch(() => [] as string[]))
    .filter((name) => !name.startsWith(".") && !known.has(name))
    .sort();
  return { jobs, unknownPrivate };
}
