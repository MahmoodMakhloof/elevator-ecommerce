/**
 * Demo data for the feature reels, on the browser test stack only (seeded
 * accounts, disposable database):
 *  - a control card with no supplier price (the quote-request reel), with a
 *    picture served from backend/uploads/demo/control-card.jpg.
 * Writes <workDir>/setup.json with what the capture script needs.
 *
 *   npx tsx setup.ts <workDir>        (from e2e/, NODE_PATH=e2e/node_modules)
 */
import * as fs from "fs";
import * as path from "path";
import { CREDS } from "../../e2e/tests/helpers";
import { apiLogin, ok } from "../../e2e/tests/money-flow-helpers";
import { API_URL } from "../../e2e/playwright.config";

const [workDir] = process.argv.slice(2);

async function main() {
  const admin = await apiLogin(CREDS.admin.email, CREDS.admin.password, "admin");
  const categories = await ok<any[]>(admin.api.get("categories/flat"), "categories");
  const sub =
    categories.find((c) => c.parentId && /plc|microprocessor|control/i.test(c.slug ?? "")) ??
    categories.find((c) => c.parentId);
  const image = `${new URL(API_URL).origin}/uploads/demo/control-card.jpg`;
  const item = await ok<any>(
    admin.api.post("items", {
      data: {
        name: "NICE 3000 control card",
        nameAr: "كارت كنترول NICE 3000",
        description: "Main control board for NICE 3000 integrated elevator controllers.",
        descriptionAr: "كارت التحكم الرئيسي لكنترولات NICE 3000 المتكاملة — بديل أصلي مطابق.",
        categoryId: sub.id,
        images: [image],
      },
    }),
    "create item",
  );
  const setup = { quoteItem: { id: item.id, slug: item.slug ?? null } };
  fs.mkdirSync(workDir, { recursive: true });
  fs.writeFileSync(path.join(workDir, "setup.json"), JSON.stringify(setup, null, 2));
  console.log(setup);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
