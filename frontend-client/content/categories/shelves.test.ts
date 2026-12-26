import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { STORE_PLACES } from "../guides/shelves";
import { ALL_CATEGORY_CONTENT } from "./index";
import { MOVED_CATEGORIES } from "./moved";

/** The division is said in four places: the database, the guide's data, these texts and the pictures. They must agree. */
const MIGRATION = join(process.cwd(), "../backend/prisma/migrations/20261226120000_catalogue_by_part/migration.sql");
const slugs = STORE_PLACES.flatMap((p) => [p.slug, ...p.shelves.map((s) => s.slug)]);

describe("the catalogue by part", () => {
  it("is the division the database gets, name for name and in the same order", () => {
    const sql = readFileSync(MIGRATION, "utf8");
    for (const place of STORE_PLACES) {
      expect(sql, place.slug).toContain(`'${place.nameAr}'`);
      const block = sql.split("UPDATE `categories` `c`\nJOIN (SELECT ").find((b) => b.includes(`ON \`p\`.\`slug\` = '${place.slug}'`) && b.includes("AS `place`"));
      const rows = [...(block ?? "").matchAll(/(?:^|UNION ALL SELECT )'([a-z-]+)'(?: AS `slug`)?, '[^']*'(?: AS `name`)?, '([^']*)'(?: AS `nameAr`)?, (\d+)/g)].map((m) => [m[1], m[2], Number(m[3])]);
      expect(rows).toEqual(place.shelves.map((s, i) => [s.slug, s.nameAr, i + 1]));
    }
  });

  it("has a text for every place and every part, and none for a shelf that is gone", () => {
    expect(ALL_CATEGORY_CONTENT.map((c) => c.slug).sort()).toEqual([...slugs].sort());
  });

  it("has a picture for each, and a small one for tiles", () => {
    for (const slug of slugs) {
      const file = (s: string) => join(process.cwd(), "public/images/categories", `${slug}${s}.webp`);
      expect([slug, existsSync(file("")), existsSync(file("-s"))]).toEqual([slug, true, true]);
      expect(statSync(file("-s")).size, slug).toBeLessThan(20_000);
    }
  });

  it("answers every old address with a shelf that exists", () => {
    const sql = readFileSync(MIGRATION, "utf8");
    for (const [from, to] of Object.entries(MOVED_CATEGORIES)) {
      expect([from, slugs.includes(from), slugs.includes(to)]).toEqual([from, false, true]);
      expect(sql).toContain(`'${from}'`);
    }
  });

  it("only links to shelves that exist", () => {
    for (const c of ALL_CATEGORY_CONTENT) for (const s of c.relatedCategories) expect([c.slug, s, slugs.includes(s)]).toEqual([c.slug, s, true]);
  });
});
