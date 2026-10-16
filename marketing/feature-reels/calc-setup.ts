/**
 * Fills the calculator's rate card on the browser test stack only (seeded
 * admin, disposable database) so the calculator reel has a result to show.
 * The amounts are placeholders, not Montra's prices: the reel blurs every
 * figure the calculator prints.
 *
 *   npx tsx calc-setup.ts        (from e2e/, NODE_PATH=e2e/node_modules)
 */
import { CREDS } from "../../e2e/tests/helpers";
import { apiLogin, ok } from "../../e2e/tests/money-flow-helpers";
import { API_URL } from "../../e2e/playwright.config";

const item = (id: string, labelAr: string, basis: string, appliesWhen: string, price: number, byTier: boolean, byCapacity: boolean) =>
  ({ id, labelAr, basis, appliesWhen, price, byTier, byCapacity });

const card = {
  version: 2,
  spreadPercent: 10,
  tierFactors: { ECONOMY: 1, STANDARD: 1.25, PREMIUM: 1.6 },
  capacityFactors: { "320": 0.9, "450": 1, "630": 1.15, "1000": 1.4 },
  items: [
    item("machine-geared", "ماكينة جير", "FIXED", "GEARED", 100000, true, true),
    item("machine-gearless", "ماكينة جيرلس", "FIXED", "GEARLESS", 140000, true, true),
    item("cabin", "الكابينة", "FIXED", "ALWAYS", 90000, true, true),
    item("controller", "لوحة الكنترول", "FIXED", "ALWAYS", 50000, true, false),
    item("safety", "أجهزة الأمان (منظم السرعة والباراشوت)", "FIXED", "ALWAYS", 30000, false, true),
    item("supervision", "الإشراف الهندسي", "FIXED", "ALWAYS", 15000, false, false),
    item("doors-semi", "أبواب نص أوتوماتيك", "PER_STOP", "SEMI_AUTOMATIC_DOORS", 12000, true, false),
    item("doors-auto", "أبواب أوتوماتيك", "PER_STOP", "AUTOMATIC_DOORS", 20000, true, false),
    item("rails", "السكك والحبال والكابلات", "PER_STOP", "ALWAYS", 10000, false, true),
    item("labor", "مصنعية التركيب", "PER_STOP", "ALWAYS", 6000, false, false),
  ],
  tiers: Object.fromEntries(
    ["ECONOMY", "STANDARD", "PREMIUM"].map((t) => [t, { maintenance: { upTo5: 1000, from6To10: 1500, from11: 2000 } }]),
  ),
};

async function main() {
  if (!/localhost|127\.0\.0\.1/.test(API_URL)) throw new Error(`refusing to write rates to ${API_URL}`);
  const admin = await apiLogin(CREDS.admin.email, CREDS.admin.password, "admin");
  await ok(admin.api.patch("admin/settings", { data: [{ key: "elevator_calculator_rates", value: JSON.stringify(card) }] }), "rates");
  console.log("calculator rates set on", API_URL);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
