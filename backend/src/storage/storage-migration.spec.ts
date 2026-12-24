import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { contentTypeFor, planMigration } from "./storage-migration";
import { LOCAL_SUBDIRS, PRIVATE_STORAGE_DIRS, PUBLIC_STORAGE_DIRS, assertKey } from "./storage.service";

const F = (ext: string) => `1752900000000-a1b2c3d4e5f6.${ext}`;
const BUCKETS = { publicBucket: "montra-public", privateBucket: "montra-private" };

function put(root: string, rel: string) {
  const full = join(root, rel);
  mkdirSync(join(full, ".."), { recursive: true });
  writeFileSync(full, "x");
}

describe("storage folders (one list for the service, the probe and the migration)", () => {
  it("every private and public folder accepts its own keys", () => {
    for (const dir of [...PUBLIC_STORAGE_DIRS, ...PRIVATE_STORAGE_DIRS]) {
      expect(() => assertKey(`${dir}/${F("png")}`)).not.toThrow();
    }
  });

  it("covers the folders StorageService writes, including tenders, market-files and uploads/voice", () => {
    expect([...PRIVATE_STORAGE_DIRS].sort()).toEqual(["market-files", "receipts", "studio", "tenders", "verification", "whatsapp-media"]);
    expect(PUBLIC_STORAGE_DIRS).toContain("uploads/voice");
  });

  it("the readiness probe checks every sub-folder", () => {
    expect(LOCAL_SUBDIRS).toEqual([
      ["public", "uploads/voice"],
      ...PRIVATE_STORAGE_DIRS.map((d) => ["private", d]),
    ]);
  });

  it("still refuses unknown folders and path tricks", () => {
    for (const bad of ["other/1-a.png", "tenders/../x.png", "market-files/a b.png", "uploads/voice/x/1-a.png", "receiptsX/1-a.png"]) {
      expect(() => assertKey(bad)).toThrow();
    }
  });
});

describe("planMigration", () => {
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "montra-migrate-"));
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it("maps uploads (incl. voice and old sub-folders) to the public bucket and every private folder to the private bucket", async () => {
    put(dir, `uploads/${F("webp")}`);
    put(dir, `uploads/voice/${F("webm")}`);
    put(dir, "uploads/products/old-photo.jpg");
    put(dir, "uploads/.gitkeep");
    for (const d of PRIVATE_STORAGE_DIRS) put(dir, `private-uploads/${d}/${F("pdf")}`);

    const { jobs, unknownPrivate } = await planMigration(dir, BUCKETS);
    const got = jobs.map((j) => [j.key, j.bucket, j.isPublic]).sort();
    expect(got).toEqual(
      [
        [`uploads/${F("webp")}`, "montra-public", true],
        [`uploads/voice/${F("webm")}`, "montra-public", true],
        ["uploads/products/old-photo.jpg", "montra-public", true],
        [`receipts/${F("pdf")}`, "montra-private", false],
        [`verification/${F("pdf")}`, "montra-private", false],
        [`tenders/${F("pdf")}`, "montra-private", false],
        [`market-files/${F("pdf")}`, "montra-private", false],
        [`whatsapp-media/${F("pdf")}`, "montra-private", false],
        [`studio/${F("pdf")}`, "montra-private", false],
      ].sort(),
    );
    expect(unknownPrivate).toEqual([]);
    for (const j of jobs) expect(j.path.startsWith(dir)).toBe(true);
  });

  it("reports (and does not copy) unknown entries under private-uploads", async () => {
    put(dir, `private-uploads/receipts/${F("png")}`);
    put(dir, "private-uploads/legacy/a.png");
    put(dir, "private-uploads/stray.txt");
    const { jobs, unknownPrivate } = await planMigration(dir, BUCKETS);
    expect(jobs.map((j) => j.key)).toEqual([`receipts/${F("png")}`]);
    expect(unknownPrivate).toEqual(["legacy", "stray.txt"]);
  });

  it("an empty server has nothing to copy", async () => {
    expect(await planMigration(dir, BUCKETS)).toEqual({ jobs: [], unknownPrivate: [] });
  });

  it("content types cover images, voice and market/tender documents", () => {
    expect(contentTypeFor(`uploads/${F("webp")}`)).toBe("image/webp");
    expect(contentTypeFor(`uploads/voice/${F("m4a")}`)).toBe("audio/mp4");
    expect(contentTypeFor(`market-files/${F("xlsx")}`)).toBe("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    expect(contentTypeFor(`tenders/${F("PDF")}`)).toBe("application/pdf");
    expect(contentTypeFor("uploads/noext")).toBe("application/octet-stream");
    expect(contentTypeFor("uploads/a.b/noext")).toBe("application/octet-stream");
  });
});
