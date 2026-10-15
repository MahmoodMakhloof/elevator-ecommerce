/**
 * Gives the browser test stack a verified, active cabin factory that prices
 * every standard option, so the studio's order step shows real quotes in the
 * ad's export clip. Test stack only (seeded admin, disposable database).
 *
 *   npx tsx setup-factory.ts        (from e2e/, NODE_PATH=e2e/node_modules)
 */
import { apiLogin, ok } from "../../e2e/tests/money-flow-helpers";
import { CREDS } from "../../e2e/tests/helpers";

const FACTORY = {
  name: "مصنع النيل للكبائن",
  companyName: "مصنع النيل للكبائن",
  email: "ad-factory@example.com",
  phone: "01000000777",
  password: "ad-factory-pass-1",
};

async function main() {
  const admin = await apiLogin(CREDS.admin.email, CREDS.admin.password, "admin");
  const list = await ok<any>(admin.api.get(`admin/cabin/manufacturers?search=${encodeURIComponent(FACTORY.email)}`), "list factories");
  const rows: any[] = Array.isArray(list) ? list : list.items ?? list.data ?? [];
  let factory = rows.find((r) => (r.user?.email ?? r.email) === FACTORY.email);
  if (!factory) factory = await ok<any>(admin.api.post("admin/cabin/manufacturers", { data: FACTORY }), "create factory");
  const id = factory.id ?? factory.traderProfile?.id ?? factory.profile?.id;
  await ok(admin.api.patch(`admin/cabin/manufacturers/${id}`, { data: { isVerified: true, isActive: true } }), "verify + activate");

  const me = await apiLogin(FACTORY.email, FACTORY.password, "trader");
  await ok(
    me.api.put("cabin/manufacturer/pricing", {
      data: {
        basePrice: 38000,
        pricePerCubicMeter: 2500,
        pricePerExtraDoor: 7500,
        minWidthMm: 600,
        maxWidthMm: 3000,
        minDepthMm: 600,
        maxDepthMm: 3500,
        minHeightMm: 2000,
        maxHeightMm: 3000,
        leadTimeDays: 21,
        maxOpenOrders: 50,
        isActive: true,
      },
    }),
    "base pricing",
  );
  const book = await ok<any>(me.api.get("cabin/manufacturer/price-book"), "price book");
  const options: any[] = (book.groups ?? []).flatMap((g: any) => g.options ?? []);
  const flat = options.length ? options : (Array.isArray(book) ? book : book.options ?? []);
  const prices = flat.map((o: any, i: number) => ({ optionId: o.optionId ?? o.id, price: 600 + (i % 9) * 350, isOffered: true }));
  for (let i = 0; i < prices.length; i += 400)
    await ok(me.api.put("cabin/manufacturer/price-book", { data: { prices: prices.slice(i, i + 400) } }), "save prices");
  console.log(`factory ${id}: ${prices.length} options priced`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
