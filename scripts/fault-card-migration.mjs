#!/usr/bin/env node
/**
 * Fault codes of a card, from one file to a migration (docs/FAULT_CODES.md, «إضافة موديل جديد»).
 *
 *   node scripts/fault-card-migration.mjs            write the migration of every backend/fault-cards/*.json that has none yet
 *   node scripts/fault-card-migration.mjs --print X  print the SQL of backend/fault-cards/X.json
 *
 * A migration that has run is never edited: to correct a published code use the admin page, or a new migration.
 * It only adds rows, and only where they do not exist, so an admin's own work is never touched.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CARDS = path.join(ROOT, "backend/fault-cards");
const MIGRATIONS = path.join(ROOT, "backend/prisma/migrations");

const q = (s) => (s === null || s === undefined || s === "" ? "NULL" : `'${String(s).replace(/\\/g, "\\\\").replace(/'/g, "''")}'`);
const slug = (code) => code.normalize("NFKC").trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "");
const COLUMNS = ["code", "slug", "ar", "en", "seg", "noteAr", "noteEn", "topic", "guides", "cats", "causes", "steps", "source"];

export function cardSql(card) {
  const { brand: b, model: m } = card;
  const rows = card.codes.map((c, i) => {
    const values = [c.code, slug(c.code), c.ar, c.en, c.segments, c.noteAr, c.noteEn, c.topic, JSON.stringify(c.guides ?? []), (c.categories ?? []).join(","), JSON.stringify(c.causes ?? []), JSON.stringify(c.steps ?? []), c.source].map((v, k) => {
      const text = k === 9 ? `'${v}'` : q(v);
      return i === 0 ? `${text} AS \`${COLUMNS[k]}\`` : text;
    });
    return `    ${i ? "UNION ALL " : ""}SELECT ${values.join(", ")}`;
  });
  return `-- ${card.codes.length} fault codes of ${b.name} ${m.name}. GENERATED from backend/fault-cards by scripts/fault-card-migration.mjs.
-- Only adds rows, and only where they do not exist: an admin's own work is never touched.

INSERT INTO \`fault_code_brands\` (\`id\`, \`slug\`, \`name\`, \`nameAr\`, \`kind\`, \`createdAt\`, \`updatedAt\`)
SELECT UUID(), ${q(b.slug)}, ${q(b.name)}, ${q(b.nameAr)}, ${q(b.kind)}, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3) FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM (SELECT \`slug\` FROM \`fault_code_brands\`) \`b\` WHERE \`b\`.\`slug\` = ${q(b.slug)});

INSERT INTO \`fault_code_models\` (\`id\`, \`brandId\`, \`slug\`, \`name\`, \`nameAr\`, \`version\`, \`createdAt\`, \`updatedAt\`)
SELECT UUID(), \`b\`.\`id\`, ${q(m.slug)}, ${q(m.name)}, ${q(m.nameAr)}, ${q(m.version)}, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)
FROM \`fault_code_brands\` \`b\`
WHERE \`b\`.\`slug\` = ${q(b.slug)}
  AND NOT EXISTS (SELECT 1 FROM (SELECT \`brandId\`, \`slug\` FROM \`fault_code_models\`) \`m\` WHERE \`m\`.\`brandId\` = \`b\`.\`id\` AND \`m\`.\`slug\` = ${q(m.slug)});

INSERT INTO \`fault_codes\`
    (\`id\`, \`modelId\`, \`code\`, \`codeSlug\`, \`meaningAr\`, \`meaningEn\`, \`segments\`, \`displayNoteAr\`, \`displayNoteEn\`, \`topic\`, \`guideSlugs\`, \`relatedCategoryIds\`,
     \`causesAr\`, \`checkStepsAr\`, \`sourceType\`, \`sourceNote\`, \`status\`, \`reviewedAt\`, \`createdById\`, \`createdAt\`, \`updatedAt\`)
SELECT UUID(), \`m\`.\`id\`, \`c\`.\`code\`, \`c\`.\`slug\`, \`c\`.\`ar\`, \`c\`.\`en\`, \`c\`.\`seg\`, \`c\`.\`noteAr\`, \`c\`.\`noteEn\`, \`c\`.\`topic\`, CAST(\`c\`.\`guides\` AS JSON),
    (SELECT JSON_ARRAYAGG(\`k\`.\`id\`) FROM \`categories\` \`k\` WHERE FIND_IN_SET(\`k\`.\`slug\` COLLATE utf8mb4_unicode_ci, \`c\`.\`cats\` COLLATE utf8mb4_unicode_ci) > 0),
    CAST(\`c\`.\`causes\` AS JSON), CAST(\`c\`.\`steps\` AS JSON), 'MANUFACTURER_MANUAL', \`c\`.\`source\`, 'REVIEWED', CURRENT_TIMESTAMP(3), ${q(card.seed)}, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)
FROM (
${rows.join("\n")}
) \`c\`
JOIN \`fault_code_brands\` \`b\` ON \`b\`.\`slug\` = ${q(b.slug)}
JOIN \`fault_code_models\` \`m\` ON \`m\`.\`brandId\` = \`b\`.\`id\` AND \`m\`.\`slug\` = ${q(m.slug)}
WHERE NOT EXISTS (
    SELECT 1 FROM (SELECT \`modelId\`, \`codeSlug\` FROM \`fault_codes\`) \`x\`
    WHERE \`x\`.\`modelId\` = \`m\`.\`id\` AND \`x\`.\`codeSlug\` COLLATE utf8mb4_unicode_ci = \`c\`.\`slug\` COLLATE utf8mb4_unicode_ci
);
`;
}

const read = (name) => JSON.parse(fs.readFileSync(path.join(CARDS, `${name}.json`), "utf8"));
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const at = process.argv.indexOf("--print");
  if (at > 0) process.stdout.write(cardSql(read(process.argv[at + 1])));
  else
    for (const f of fs.readdirSync(CARDS).filter((f) => f.endsWith(".json")).sort()) {
      const card = read(f.slice(0, -5));
      const file = path.join(MIGRATIONS, card.migration, "migration.sql");
      if (fs.existsSync(file)) {
        console.log(`has its migration: ${f}`);
        continue;
      }
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, cardSql(card));
      console.log(`wrote ${path.relative(ROOT, file)} (${card.codes.length} codes)`);
    }
}
