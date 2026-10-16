/**
 * Demo data for the partners reel, on the browser test stack only (seeded
 * accounts, disposable database):
 *  - the seeded supplier gets a paid order (it becomes the cheapest on one item);
 *  - a cabin factory with a full price book gets a cabin order offer.
 * Writes <workDir>/setup.json with what the capture script needs.
 *
 *   npx tsx setup.ts <workDir>        (from e2e/, NODE_PATH=e2e/node_modules)
 */
import * as fs from "fs";
import * as path from "path";
import { CREDS } from "../../e2e/tests/helpers";
import { apiLogin, ensurePaymentSettings, ok, uploadReceipt } from "../../e2e/tests/money-flow-helpers";

const SUPPLIER = CREDS.trader;
const FACTORY = {
  name: "مصنع النيل للكبائن",
  companyName: "مصنع النيل للكبائن",
  email: "ad-factory@example.com",
  phone: "01000000777",
  password: "ad-factory-pass-1",
};
const ADDRESS = {
  fullName: "م. أحمد سمير",
  phone: "01098765432",
  street: "٢٢ شارع النزهة، مصر الجديدة",
  city: "القاهرة",
  governorate: "Cairo",
};
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function supplierOrder() {
  const admin = await apiLogin(CREDS.admin.email, CREDS.admin.password, "admin");
  const customer = await apiLogin(CREDS.customer.email, CREDS.customer.password, "client");
  const supplier = await apiLogin(SUPPLIER.email, SUPPLIER.password, "trader");
  await ensurePaymentSettings(admin);

  // Undercut the market by a little on one in-stock item, so the order is ours.
  const listings = await ok<any[]>(supplier.api.get("supplier/listings"), "listings");
  const pick = listings.find((l) => l.status === "ACTIVE" && l.stock >= 5 && Number(l.supplierPrice) > 500) ?? listings[0];
  const market = await ok<any[]>(customer.api.get(`items/${pick.itemId}/offers`).catch(() => null as any), "offers").catch(() => []);
  const lowest = Math.min(Number(pick.supplierPrice), ...(Array.isArray(market) ? market.map((m: any) => Number(m.price ?? m.supplierPrice) || Infinity) : []));
  await ok(supplier.api.patch(`supplier/listings/${pick.id}`, { data: { supplierPrice: Math.floor(Math.min(lowest, Number(pick.supplierPrice)) * 0.9) } }), "undercut");

  const placed = await ok<any>(
    customer.api.post("orders", {
      data: {
        items: [{ itemId: pick.itemId, quantity: 2 }],
        paymentMethod: "BANK_TRANSFER",
        bankTransferAmount: "FULL",
        idempotencyKey: `ad-${Date.now()}-${Math.random().toString(36).slice(2)}`,
        shippingAddress: ADDRESS,
      },
    }),
    "place order",
  );
  const order = placed.order ?? placed;
  await ok(
    customer.api.post(`orders/${order.id}/payment-receipt`, {
      data: { receiptUrl: await uploadReceipt(customer), reference: `AD-${Date.now()}` },
    }),
    "receipt",
  );
  await ok(admin.api.patch(`orders/${order.id}/deposit`, { data: { action: "CONFIRM" } }), "confirm transfer");

  for (let i = 0; i < 20; i++) {
    const res = await supplier.api.get(`orders/${order.id}`);
    if (res.ok()) {
      const own = await res.json();
      if (own.subOrders?.length) return { orderNumber: order.orderNumber as string, subOrderId: own.subOrders[0].id as string, itemName: pick.item?.nameAr || pick.item?.name };
    }
    await wait(1000);
  }
  throw new Error("the order was not assigned to the seeded supplier (another supplier is cheaper?)");
}

async function cabinOffer() {
  const admin = await apiLogin(CREDS.admin.email, CREDS.admin.password, "admin");
  const list = await ok<any>(admin.api.get(`admin/cabin/manufacturers?search=${encodeURIComponent(FACTORY.email)}`), "factories");
  const rows: any[] = Array.isArray(list) ? list : list.items ?? list.data ?? [];
  let factory = rows.find((r) => (r.user?.email ?? r.email) === FACTORY.email);
  if (!factory) factory = await ok<any>(admin.api.post("admin/cabin/manufacturers", { data: FACTORY }), "create factory");
  const factoryId = factory.id ?? factory.traderProfile?.id;
  await ok(admin.api.patch(`admin/cabin/manufacturers/${factoryId}`, { data: { isVerified: true, isActive: true } }), "activate");

  const me = await apiLogin(FACTORY.email, FACTORY.password, "trader");
  await ok(
    me.api.put("cabin/manufacturer/pricing", {
      data: {
        basePrice: 38000, pricePerCubicMeter: 2500, pricePerExtraDoor: 7500,
        minWidthMm: 600, maxWidthMm: 3000, minDepthMm: 600, maxDepthMm: 3500, minHeightMm: 2000, maxHeightMm: 3000,
        leadTimeDays: 21, maxOpenOrders: 50, isActive: true,
      },
    }),
    "pricing",
  );
  const book = await ok<any>(me.api.get("cabin/manufacturer/price-book"), "price book");
  const options: any[] = (book.groups ?? []).flatMap((g: any) => (g.options ?? []).map((o: any) => ({ ...o, group: g })));
  await ok(
    me.api.put("cabin/manufacturer/price-book", {
      data: { prices: options.map((o, i) => ({ optionId: o.optionId ?? o.id, price: 600 + (i % 9) * 350, isOffered: true })) },
    }),
    "prices",
  );

  // One option per required group: a design the factory can build.
  const byGroup = new Map<string, string>();
  for (const o of options) {
    const g = o.group?.groupId ?? o.group?.id;
    if (g && !byGroup.has(g) && (o.group?.isRequired ?? true)) byGroup.set(g, o.optionId ?? o.id);
  }
  const customer = await apiLogin(CREDS.customer.email, CREDS.customer.password, "client");
  const design = await ok<any>(
    customer.api.post("cabin/designs", {
      data: {
        name: "كابينة عمارة النزهة",
        widthMm: 1400,
        depthMm: 1100,
        heightMm: 2200,
        doorPlacements: [{ wall: "FRONT", offsetMm: 250, widthMm: 900 }],
        optionIds: [...byGroup.values()],
      },
    }),
    "design",
  );
  const submitted = await ok<any>(
    customer.api.post(`cabin/designs/${design.id}/submit`, { data: { notes: "عمارة سكنية ١٠ أدوار", shippingAddress: ADDRESS } }),
    "submit design",
  );
  const order = submitted.order ?? submitted;
  await ok(
    customer.api.post(`cabin/orders/${order.id}/deposit-receipt`, {
      data: { receiptUrl: await uploadReceipt(customer), reference: `CAB-${Date.now()}` },
    }),
    "deposit",
  );
  await ok(admin.api.patch(`admin/cabin/orders/${order.id}/confirm-deposit`), "confirm deposit");
  return { cabinOrderId: order.id as string, factoryEmail: FACTORY.email, factoryPassword: FACTORY.password };
}

async function main() {
  const workDir = process.argv[2];
  fs.mkdirSync(workDir, { recursive: true });
  const out = { supplier: await supplierOrder(), cabin: await cabinOffer() };
  fs.writeFileSync(path.join(workDir, "setup.json"), JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
