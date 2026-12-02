/**
 * Supplier demo: from the account the platform creates, through settings,
 * WhatsApp, products, the Excel price sheet (download → edit → upload →
 * change prices → upload again), an order from WhatsApp to delivery, and
 * settlement with the platform.
 *
 * Runs against the isolated stack (scripts/ci/browser-stack.sh up); never
 * against production. Usage: see demo/record.sh.
 */
import { chromium, type Page, type BrowserContext } from "@playwright/test";
import * as fs from "fs";
import * as path from "path";
import { execFileSync } from "child_process";
import * as XLSX from "../../backend/node_modules/xlsx";
import {
  apiLogin,
  ensurePaymentSettings,
  ok,
  uploadReceipt,
} from "../tests/money-flow-helpers";
import { CREDS } from "../tests/helpers";
import {
  chapter,
  click,
  demoContext,
  hideStage,
  pause,
  pointAt,
  say,
  scrollBy,
  spotlight,
  spreadsheet,
  summaryCard,
  type,
  whatsappPhone,
} from "./demo-kit";

const TRADER = process.env.TRADER_URL || "http://localhost:3002";
const ADMIN = process.env.ADMIN_URL || "http://localhost:3003";
const OUT = process.argv[2] || "demo-out/supplier";
const MONTRA_NUMBER = "201000000000";

const SUPPLIER = {
  name: "محمد النور",
  email: `elnour.parts${process.env.DEMO_SUFFIX ?? ""}@example.com`,
  phone: "01012345678",
  password: "Nour@2026",
  company: "النور لقطع غيار المصاعد",
  address: "١٤ شارع الجيش، العباسية",
  city: "القاهرة",
  governorate: "القاهرة",
};

const adminCreds = {
  username: process.env.ADMIN_BASIC_AUTH_USER || "montra-e2e",
  password: process.env.ADMIN_BASIC_AUTH_PASS || "montra-e2e-not-a-secret",
};

async function adminLogin(page: Page) {
  await page.goto(`${ADMIN}/login`);
  await page.locator("#email").fill(CREDS.admin.email);
  await page.locator("#password").fill(CREDS.admin.password);
  await page.getByRole("button", { name: "تسجيل الدخول" }).click();
  await page.waitForURL(/\/dashboard/, { timeout: 30_000 });
}

async function waitToast(page: Page, text: string | RegExp) {
  await page.getByText(text).first().waitFor({ timeout: 20_000 });
}

/** WhatsApp card states, served to the page so the real card can be shown linking. */
async function fakeWhatsApp(ctx: BrowserContext, state: { linked: boolean }) {
  await ctx.route("**/api/v1/trader/whatsapp/link-code", (route) =>
    route.fulfill({
      json: {
        code: "MONTRA-7K2Q9XPA",
        expiresAt: new Date(Date.now() + 15 * 60_000).toISOString(),
        waLink: `https://wa.me/${MONTRA_NUMBER}?text=MONTRA-7K2Q9XPA`,
      },
    }),
  );
  await ctx.route("**/api/v1/trader/whatsapp", (route) => {
    if (route.request().method() !== "GET") return route.fulfill({ json: {} });
    return route.fulfill({
      json: {
        available: true,
        montraNumber: MONTRA_NUMBER,
        linked: state.linked,
        phone: state.linked ? `2${SUPPLIER.phone}` : null,
        notify: state.linked,
        linkedAt: state.linked ? new Date().toISOString() : null,
      },
    });
  });
}

function readSheet(file: string) {
  const wb = XLSX.read(fs.readFileSync(file));
  const ws = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json<any[]>(ws, { header: 1, raw: true, defval: "" });
  return { wb, ws, rows };
}

/** Writes the edited rows back into the same workbook (first sheet), keeping its other sheets. */
function writeSheet(file: string, wb: XLSX.WorkBook, rows: any[][]) {
  const name = wb.SheetNames[0];
  const ws = XLSX.utils.aoa_to_sheet(rows);
  (ws as any)["!views"] = (wb.Sheets[name] as any)["!views"];
  wb.Sheets[name] = ws;
  fs.writeFileSync(file, XLSX.write(wb, { type: "buffer", bookType: "xlsx" }));
}

const toArabicDigits = (n: number) =>
  n.toLocaleString("ar-EG", { useGrouping: true, maximumFractionDigits: 2 });

let lastPage: Page | null = null;

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const files = path.join(OUT, "files");
  fs.mkdirSync(files, { recursive: true });

  const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM_EXECUTABLE || undefined });
  const ctx = await demoContext(browser, OUT, { httpCredentials: adminCreds });
  const wa = { linked: false };
  await fakeWhatsApp(ctx, wa);
  const page = await ctx.newPage();
  lastPage = page;

  // ─── Intro ───────────────────────────────────────────────────────────────
  await page.goto(`${TRADER}/login`);
  await chapter(page, "دليل الموردين", "إزاي تبيع قطع غيار المصاعد على مونترا", "من أول ما نفتحلك الحساب لحد ما فلوسك توصلك", 5200);

  // ─── 1. The platform opens the account ───────────────────────────────────
  await chapter(page, "الخطوة ١", "إحنا بنسجّلك", "فريق مونترا بيعمل حسابك ويسلّمك الإيميل والباسورد");
  await adminLogin(page);
  await page.goto(`${ADMIN}/dashboard/traders/new`);
  await page.locator("#name").waitFor();
  await say(page, "من لوحة الإدارة، فريق المنصة بيضيف المورد الجديد ببياناته الأساسية.", { step: "١" });
  await type(page, page.locator("#name"), SUPPLIER.name);
  await type(page, page.locator("#email"), SUPPLIER.email);
  await type(page, page.locator("#phone"), SUPPLIER.phone);
  await type(page, page.locator("#password"), SUPPLIER.password);
  await type(page, page.locator("#companyName"), SUPPLIER.company);
  await say(page, "الإيميل والباسورد دول هما اللي هتدخل بيهم على بوابة الموردين.", { step: "١" });
  await click(page, page.getByRole("button", { name: "إنشاء التاجر" }));
  await waitToast(page, "تم إنشاء التاجر بنجاح");
  const traderId = sql(`select t.id from trader_profiles t join users u on u.id=t.userId where u.email='${SUPPLIER.email}'`);
  await page.goto(`${ADMIN}/dashboard/traders/${traderId}`);
  await page.getByRole("button", { name: "تعديل" }).first().waitFor({ timeout: 20_000 });
  await say(page, "بعد مراجعة أوراق الشركة، الفريق بيوثّق الحساب عشان يبدأ يستقبل طلبات.", { step: "١" });
  await click(page, page.getByRole("button", { name: "تعديل" }).first());
  await click(page, page.locator("#isVerified"));
  await click(page, page.getByRole("button", { name: "حفظ التغييرات" }));
  await page.getByRole("dialog").waitFor({ state: "hidden", timeout: 20_000 }).catch(() => undefined);
  await say(page, "الحساب اتعمل. هيوصلك الإيميل والباسورد من فريق مونترا، وتقدر تغيّر الباسورد بعد كده من الإعدادات.", { step: "١" });

  // ─── 2. First login ──────────────────────────────────────────────────────
  await page.context().clearCookies();
  await page.goto(`${TRADER}/login`);
  await chapter(page, "الخطوة ٢", "أول دخول على بوابة الموردين", "trader.montralift.com");
  await say(page, "افتح trader.montralift.com واكتب الإيميل والباسورد اللي استلمتهم.", { step: "٢" });
  await type(page, page.locator("#email"), SUPPLIER.email);
  await type(page, page.locator("#password"), SUPPLIER.password);
  await click(page, page.getByRole("button", { name: "دخول", exact: true }));
  await page.waitForURL(/\/dashboard/, { timeout: 30_000 });
  await pause(page, 1500);
  await say(page, "دي الصفحة الرئيسية: ملخص طلباتك ومنتجاتك وحسابك مع المنصة في مكان واحد.", { step: "٢" });

  // ─── 3. Settings ─────────────────────────────────────────────────────────
  await chapter(page, "الخطوة ٣", "ظبّط بيانات شركتك", "رقم الموبايل، العنوان، ومكان استلام الشحنات");
  await page.goto(`${TRADER}/dashboard/settings`);
  await page.locator("#phone").waitFor();
  await say(page, "من «الإعدادات» ← «الشركة» كمّل بيانات شركتك.", { step: "٣" });
  await type(page, page.locator("#phone"), SUPPLIER.phone);
  await type(page, page.locator("#address"), SUPPLIER.address);
  await type(page, page.locator("#city"), SUPPLIER.city);
  await type(page, page.locator("#governorate"), SUPPLIER.governorate);
  const pickup = page.locator("#pickupSectionId");
  if (await pickup.count()) {
    await say(page, "اختار «منطقة استلام الشحنات»: المكان اللي المندوب هيستلم منه الطلبات.", { step: "٣" });
    await click(page, pickup);
    const opt = page.getByRole("option").nth(1);
    if (await opt.count()) await click(page, opt);
    else await page.keyboard.press("Escape");
  }
  await click(page, page.getByRole("button", { name: "حفظ التغييرات" }).first());
  await page.getByText("تم حفظ بيانات الشركة").first().waitFor({ timeout: 15_000 }).catch(() => undefined);
  await say(page, "اتحفظت. وفي تبويب «الأمان» تقدر تغيّر الباسورد في أي وقت.", { step: "٣" });

  // ─── 4. WhatsApp ─────────────────────────────────────────────────────────
  await chapter(page, "الخطوة ٤", "اربط الواتساب", "عشان كل طلب جديد يوصلك على موبايلك فورًا");
  await page.getByRole("tab", { name: "الإشعارات" }).click();
  await pause(page, 1200);
  await say(page, "من تبويب «الإشعارات» اضغط «ربط واتساب».", { step: "٤" });
  await click(page, page.getByRole("button", { name: "ربط واتساب" }));
  await page.getByText("MONTRA-7K2Q9XPA").first().waitFor({ timeout: 15_000 });
  await say(page, "هيظهرلك كود ربط. اضغط «افتح واتساب» وهتلاقي الرسالة جاهزة، ابعتها وبس.", { step: "٤" });
  await spotlight(page, page.getByText("افتح واتساب").first(), 2000);
  await whatsappPhone(
    page,
    [
      { from: "me", text: "تفعيل إشعارات مونترا MONTRA-7K2Q9XPA" },
      {
        from: "montra",
        text: `✅ تمام، رقمك اتربط بحساب «${SUPPLIER.company}» على مونترا.\nهيوصلك هنا إشعارات الطلبات أول بأول.\nلو عايز توقفها ابعت كلمة "إيقاف" في أي وقت.`,
      },
    ],
    "بتبعت الكود لرقم مونترا على واتساب، والرقم بيتربط بحسابك في ثواني.",
  );
  wa.linked = true;
  await page.reload();
  await page.getByRole("tab", { name: "الإشعارات" }).click();
  await page.getByText("مربوط بالرقم").first().waitFor({ timeout: 15_000 });
  await say(page, "خلاص، الواتساب مربوط. أي طلب جديد هيوصلك عليه رسالة فيها لينك الطلب.", { step: "٤" });

  // ─── 5. Add a product by hand ────────────────────────────────────────────
  await chapter(page, "الخطوة ٥", "ضيف منتجاتك وأسعارك", "منتج منتج من البوابة، أو كلهم مرة واحدة بشيت Excel");
  await page.goto(`${TRADER}/dashboard/listings`);
  await pause(page, 1500);
  await say(page, "«منتجاتي» فاضية لسه. هنبدأ بمنتج واحد من زرار «ضيف منتج».", { step: "٥" });
  await click(page, page.getByRole("link", { name: "إضافة منتج" }).or(page.getByRole("button", { name: "إضافة منتج" })).first());
  await page.waitForURL(/listings\/new/);
  await pause(page, 1200);
  await say(page, "دوّر على الصنف في كتالوج مونترا واختاره.", { step: "٥" });
  const picker = page.getByRole("combobox").first();
  await click(page, picker);
  await page.keyboard.type("شاشة", { delay: 120 });
  await pause(page, 1200);
  await click(page, page.getByRole("option").first());
  await say(page, "اكتب سعرك والمخزون اللي عندك ومدة التجهيز.", { step: "٥" });
  await type(page, page.getByLabel(/سعرك/).first(), "720");
  await type(page, page.getByLabel(/المخزون/).first(), "40");
  await type(page, page.getByLabel(/مدة التجهيز/).first(), "1");
  await click(page, page.getByRole("button", { name: "إضافة المنتج" }));
  await page.getByText("تمت إضافة المنتج").first().waitFor({ timeout: 20_000 }).catch(() => undefined);
  await page.goto(`${TRADER}/dashboard/listings`);
  await pause(page, 1200);
  await say(page, "المنتج اتضاف وبقى ظاهر للعملاء. بس سعرك ومورّدك مش بيظهروا للعميل: العميل بيتعامل مع مونترا بس.", { step: "٥" });

  // ─── 6. Request a missing product ────────────────────────────────────────
  await chapter(page, "الخطوة ٦", "صنف مش موجود في الكتالوج؟", "اطلب إضافته وفريق المنصة يراجعه");
  await page.goto(`${TRADER}/dashboard/item-requests`);
  await pause(page, 1200);
  await click(page, page.getByRole("button", { name: "اطلب إضافة صنف" }).first());
  await pause(page, 800);
  await say(page, "اكتب اسم الصنف وماركته ووصف بسيط، ولو معاك صور ضيفها.", { step: "٦" });
  await type(page, page.getByLabel("اسم الصنف بالعربية"), "كارتة تحكم باب أوتوماتيك فيرمتور VF5+");
  await type(page, page.getByLabel("اسم الصنف بالإنجليزية"), "Fermator VF5+ door controller");
  const cat = page.getByLabel("القسم").first();
  if (await cat.count()) {
    await click(page, cat);
    await pause(page, 600);
    const opt = page.getByRole("option").nth(1);
    if (await opt.count()) await click(page, opt);
    else await page.keyboard.press("Escape");
  }
  const brand = page.getByLabel("الماركة");
  if (await brand.count()) await type(page, brand.first(), "Fermator");
  const desc = page.getByLabel("الوصف");
  if (await desc.count()) await type(page, desc.first(), "كارتة أصلية لموتور باب فيرمتور، متوافقة مع VF5 و VF5+.");
  await click(page, page.getByRole("button", { name: "أرسل الطلب" }));
  await waitToast(page, "طلبك اتبعت وفريق المنصة هيراجعه").catch(() => undefined);
  await say(page, "الطلب اتبعت. أول ما الفريق يضيف الصنف هيوصلك إشعار وتقدر تضيف سعرك عليه.", { step: "٦" });

  // ─── 7. Excel: the whole catalogue, priced in one go ─────────────────────
  await chapter(page, "الخطوة ٧", "كل أسعارك في شيت Excel واحد", "نزّل الشيت ← اكتب أسعارك ← ارفعه. ولما الأسعار تتغير: عدّل وارفعه تاني", 5200);
  await page.goto(`${TRADER}/dashboard/listings`);
  await pause(page, 1200);
  await say(page, "بدل ما تضيف منتج منتج: اضغط «نزّل كل الأصناف». هينزلك شيت فيه كل أصناف الكتالوج.", { step: "٧" });
  const [catalogDl] = await Promise.all([
    page.waitForEvent("download"),
    click(page, page.getByRole("button", { name: "تنزيل كل الأصناف" })),
  ]);
  const catalogFile = path.join(files, "all-items.xlsx");
  await catalogDl.saveAs(catalogFile);
  const cat0 = readSheet(catalogFile);
  const header = cat0.rows[0].map(String);
  const data = cat0.rows.slice(1).filter((r) => r[0]);
  // Price five lines, a little under each item's market price so the platform routes orders here.
  const marketMin = await marketPrices(data.map((r) => String(r[0])));
  const picks = data
    .filter((r) => marketMin.has(String(r[0])))
    .slice(0, 6)
    .map((r) => ({ row: r, price: Math.round((marketMin.get(String(r[0]))! * 0.97) / 5) * 5, stock: 25 }));
  await spreadsheet(
    page,
    "all-items.xlsx",
    header,
    data.slice(0, 9).map((r) => {
      const p = picks.find((x) => x.row === r);
      return { cells: [r[0], r[1], r[2] ?? "", r[3] ?? ""], edits: p ? { 2: p.price, 3: p.stock } : undefined };
    }),
    "افتح الشيت واكتب سعرك والمخزون قدام الأصناف اللي بتبيعها. الصنف اللي مش بتبيعه سيبه فاضي. وماتغيّرش عمود الكود.",
    { editMs: 350 },
  );
  const firstRows = cat0.rows.map((r, i) => {
    if (i === 0) return r;
    const p = picks.find((x) => x.row[0] === r[0]);
    return p ? [r[0], r[1], p.price, p.stock] : [r[0], r[1], "", ""];
  });
  const firstUpload = path.join(files, "all-items-filled.xlsx");
  writeSheet(firstUpload, cat0.wb, firstRows);

  await say(page, "احفظ الشيت وارجع لـ«منتجاتي» واضغط «استورد Excel».", { step: "٧" });
  await pointAt(page, page.getByRole("button", { name: "استيراد Excel" }));
  await page.locator('input[type="file"]').first().setInputFiles(firstUpload);
  const dialog = page.getByRole("dialog");
  await dialog.getByText("راجع الملف قبل اعتماده").waitFor({ timeout: 30_000 });
  await pause(page, 1200);
  await say(page, "قبل ما يتحفظ أي حاجة، المنصة بتعرضلك مراجعة: كل صف، هل هو منتج جديد ولا تحديث، وهل السعر منطقي.", { step: "٧" });
  await spotlight(page, dialog.getByText("منتج جديد").first(), 1800);
  await say(page, "لو فيه رقم غلط تقدر تعدّله هنا على طول. كله تمام؟ اضغط «اعتمد».", { step: "٧" });
  await click(page, dialog.getByRole("button", { name: /^اعتماد \S+ صف/ }));
  await page.getByText(/تم تطبيق الملف/).first().waitFor({ timeout: 30_000 });
  await say(page, "خلاص، كل المنتجات دي اتضافت بأسعارها في خطوة واحدة.", { step: "٧" });
  await pause(page, 800);
  await scrollBy(page, 420);
  await pause(page, 1800);
  await scrollBy(page, -420);

  // ─── 8. Prices changed: edit and re-upload ───────────────────────────────
  await chapter(page, "الخطوة ٨", "الأسعار اتغيرت؟", "نزّل شيت منتجاتك، غيّر السعر، وارفعه تاني. دقيقة واحدة", 5200);
  await say(page, "اضغط «صدّر Excel»: هينزلك شيت بمنتجاتك انت بس، بأسعارك الحالية.", { step: "٨" });
  const [mineDl] = await Promise.all([
    page.waitForEvent("download"),
    click(page, page.getByRole("button", { name: "تصدير Excel" })),
  ]);
  const mineFile = path.join(files, "my-listings.xlsx");
  await mineDl.saveAs(mineFile);
  const mine = readSheet(mineFile);
  const mHeader = mine.rows[0].map(String);
  const mData = mine.rows.slice(1).filter((r) => r[0]);
  // Raise three prices (one typed with Arabic digits, as an Arabic keyboard would) and restock one.
  const changes = new Map<number, { price?: number; priceText?: string; stock?: number }>();
  mData.slice(0, 3).forEach((r, i) => {
    const price = Math.round((Number(r[2]) * 1.08) / 5) * 5;
    changes.set(i, i === 1 ? { price, priceText: toArabicDigits(price) } : { price });
  });
  if (mData[3]) changes.set(3, { stock: Number(mData[3][3] || 0) + 20 });
  await spreadsheet(
    page,
    "my-listings.xlsx",
    mHeader,
    mData.map((r, i) => {
      const c = changes.get(i);
      const edits: Record<number, string | number> = {};
      if (c?.price !== undefined) edits[2] = c.priceText ?? c.price;
      if (c?.stock !== undefined) edits[3] = c.stock;
      return { cells: [r[0], r[1], r[2], r[3]], edits };
    }),
    "غيّر السعر أو المخزون في الخانة وبس. حتى لو كتبت بالأرقام العربي (١٢٣) المنصة بتفهمها.",
    { editMs: 600, holdMs: 3200 },
  );
  const secondRows = mine.rows.map((r, i) => {
    if (i === 0) return r;
    const c = changes.get(i - 1);
    if (!c) return r;
    return [r[0], r[1], c.priceText ?? c.price ?? r[2], c.stock ?? r[3]];
  });
  const secondUpload = path.join(files, "my-listings-new-prices.xlsx");
  writeSheet(secondUpload, mine.wb, secondRows);

  await say(page, "ارفع نفس الشيت تاني من «استورد Excel».", { step: "٨" });
  await pointAt(page, page.getByRole("button", { name: "استيراد Excel" }));
  await page.locator('input[type="file"]').first().setInputFiles(secondUpload);
  await dialog.getByText("راجع الملف قبل اعتماده").waitFor({ timeout: 30_000 });
  await pause(page, 1000);
  await say(page, "المراجعة بتوضحلك كل تغيير: السعر الجديد وجنبه «دلوقتي» يعني السعر القديم. مفيش حاجة بتتغير من غير ما تشوفها.", { step: "٨" });
  const updateFilter = dialog.getByRole("tab", { name: /تحديث/ }).or(dialog.getByRole("button", { name: /^تحديث/ })).first();
  if (await updateFilter.count()) await click(page, updateFilter);
  await spotlight(page, dialog.getByText("الآن:").first(), 2200);
  await click(page, dialog.getByRole("button", { name: /^اعتماد \S+ صف/ }));
  await page.getByText(/تم تطبيق الملف/).first().waitFor({ timeout: 30_000 });
  await say(page, "الأسعار الجديدة اشتغلت فورًا. احتفظ بالشيت ده عندك: كل ما الأسعار تتغير عدّله وارفعه تاني.", { step: "٨", hold: 5200 });

  // ─── 9. An order arrives on WhatsApp ─────────────────────────────────────
  const order = await placeOrderFor(picks[0].row[0] as string);
  await chapter(page, "الخطوة ٩", "جالك طلب!", "الإشعار بيوصلك على الواتساب وفي البوابة");
  await whatsappPhone(
    page,
    [
      {
        from: "montra",
        text: `🔔 *${order.title || "طلب جديد مُسند إليك"}*\n${order.message || `تم إسناد طلب جديد إليك ضمن الطلب رقم ${order.orderNumber}. جهّز الشحنة.`}\nhttps://trader.montralift.com/dashboard/sub-orders/${order.subOrderId.slice(0, 8)}…`,
      },
    ],
    "العميل دفع والمنصة أكدت الدفع، فالطلب اتحوّل لك. اضغط اللينك في الرسالة.",
    3200,
  );
  await page.goto(`${TRADER}/dashboard/orders/${order.subOrderId}`);
  await page.getByText(order.orderNumber).first().waitFor({ timeout: 30_000 });
  await pause(page, 1200);
  await say(page, "اللينك بيفتحلك الطلب: الأصناف والكميات وعنوان التسليم وتليفون المستلم.", { step: "٩" });
  await scrollBy(page, 360);
  await pause(page, 1500);
  await say(page, "وهنا «مستحقك»: المبلغ اللي ليك في الطلب ده.", { step: "٩" });
  await scrollBy(page, -360);

  // ─── 10. Ship and deliver ────────────────────────────────────────────────
  await chapter(page, "الخطوة ١٠", "جهّز واشحن لحد التسليم", "زرارين بس");
  await say(page, "لما الشحنة تجهز اضغط «جهّز واشحن» واختار حجمها عشان نبعتلك العربية المناسبة.", { step: "١٠" });
  await click(page, page.getByRole("button", { name: "جهّز واشحن" }).filter({ visible: true }).first());
  const shipDialog = page.getByRole("dialog");
  await click(page, shipDialog.getByRole("radio").first());
  await click(page, shipDialog.getByRole("button", { name: "أكّد الشحن" }));
  await shipDialog.waitFor({ state: "hidden", timeout: 20_000 });
  await say(page, "تقدر تطبع «إذن التسليم» يمضي عليه المستلم.", { step: "١٠" });
  const note = page.getByRole("button", { name: /طباعة إذن التسليم/ }).or(page.getByRole("link", { name: /طباعة إذن التسليم/ })).first();
  if (await note.count()) await spotlight(page, note, 2000);
  await say(page, "وبعد ما العميل يستلم اضغط «سُلِّم للعميل».", { step: "١٠" });
  await click(page, page.getByRole("button", { name: "تم التسليم للعميل" }).filter({ visible: true }).first());
  await click(page, page.getByRole("button", { name: "نعم، تم التسليم" }));
  await page.getByRole("button", { name: "تم التسليم للعميل" }).filter({ visible: true }).waitFor({ state: "detached", timeout: 20_000 }).catch(() => undefined);
  await say(page, "الطلب اتقفل كـ«اتسلّم». والعميل بيتابع كل خطوة من ناحيته.", { step: "١٠" });

  // ─── 11. Settlement ──────────────────────────────────────────────────────
  await chapter(page, "الخطوة ١١", "التسوية مع المنصة", "مستحقك بيتحوّل لك، وكل حركة متسجلة قدامك");
  await page.goto(`${TRADER}/dashboard/balance`);
  await pause(page, 2000);
  await say(page, "«الحساب مع المنصة»: هنا هتعرف المنصة عليها لك كام، أو عليك كام لو الطلب كان كاش عند التسليم.", { step: "١١" });
  await scrollBy(page, 380);
  await pause(page, 1500);
  await scrollBy(page, -380);

  await adminLogin(page);
  await page.goto(`${ADMIN}/dashboard/commissions/supplier-payouts`);
  await page.getByText(SUPPLIER.company).first().waitFor({ timeout: 30_000 });
  await say(page, "من ناحية المنصة: أول ما الاستلام يتأكد، الفريق بيحوّل مستحقك بنكي أو إنستاباي ويسجّل رقم العملية.", { step: "١١" });
  const row = page.getByRole("row").filter({ hasText: SUPPLIER.company }).first();
  const confirmBtn = row.getByRole("button", { name: "تأكيد الاستلام" });
  if (await confirmBtn.count()) {
    await click(page, confirmBtn.first());
    const box = page.getByRole("dialog").or(page.getByRole("alertdialog")).first();
    await type(page, box.locator("textarea").first(), "اتصلنا بالعميل وأكد الاستلام");
    await click(page, box.getByRole("button", { name: "تأكيد الاستلام" }));
    await box.waitFor({ state: "hidden", timeout: 20_000 }).catch(() => undefined);
    await pause(page, 2000);
  }
  await click(page, row.getByRole("button", { name: "تسجيل تحويل" }));
  await type(page, page.locator("#payout-reference"), "INSTA-48213");
  await click(page, page.getByRole("dialog").getByRole("button", { name: "تسجيل التحويل" }));
  await page.getByRole("dialog").waitFor({ state: "hidden", timeout: 20_000 }).catch(() => undefined);
  await pause(page, 2500);

  await page.goto(`${TRADER}/dashboard/balance`);
  await pause(page, 2000);
  await say(page, "وعندك في البوابة: الرصيد اتسوّى، والتحويل ظاهر بالمبلغ ورقم العملية.", { step: "١١" });
  const ledger = page.getByText("حركة الحساب").first();
  if (await ledger.count()) {
    await ledger.scrollIntoViewIfNeeded();
    await pause(page, 600);
    await scrollBy(page, 200);
    await say(page, "«حركة الحساب»: كل طلب وكل تحويل متسجّل بتاريخه، فتقدر تراجع حسابك في أي وقت.", { step: "١١" });
  }

  await summaryCard(page, "ملخص", [
    "مونترا بتعملك الحساب وتسلّمك الإيميل والباسورد",
    "كمّل بيانات شركتك واربط الواتساب",
    "ضيف منتجاتك واحد واحد أو كلهم بشيت Excel",
    "الأسعار اتغيرت؟ نزّل شيتك، عدّل، وارفعه تاني",
    "صنف مش موجود؟ اطلب إضافته",
    "الطلب يوصلك على الواتساب ← اشحن ← اتسلّم",
    "مستحقك بيتحوّل لك ومتسجّل في «الحساب مع المنصة»",
  ]);
  await hideStage(page);

  const video = page.video();
  await ctx.close();
  await browser.close();
  const p = await video!.path();
  fs.renameSync(p, path.join(OUT, "raw.webm"));
  console.log("RAW", path.join(OUT, "raw.webm"));
}

/** One query against the demo stack's own database (never production). */
function sql(query: string): string {
  return execFileSync(
    "docker",
    ["exec", process.env.DEMO_MYSQL_CONTAINER || "mysqltest", "mysql", "--default-character-set=utf8mb4", "-uroot", "-ptestroot", "-N", "-e", query, process.env.DEMO_DB || "montra_test_browser"],
    { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
  ).trim();
}

/** The lowest current supplier price per item, read from the demo stack's own database. */
async function marketPrices(itemIds: string[]): Promise<Map<string, number>> {
  const ids = itemIds.filter((id) => /^[0-9a-f-]{36}$/.test(id));
  const out = new Map<string, number>();
  if (!ids.length) return out;
  const query = `select itemId, min(supplierPrice) from supplier_listings where itemId in (${ids.map((i) => `'${i}'`).join(",")}) group by itemId`;
  for (const line of sql(query).split("\n")) {
    const [id, price] = line.split("\t");
    if (id && Number(price) > 0) out.set(id, Number(price));
  }
  return out;
}

/** A paid bank-transfer order for one item, confirmed by finance (all through the API). */
async function placeOrderFor(itemId: string) {
  const admin = await apiLogin(CREDS.admin.email, CREDS.admin.password, "admin");
  const customer = await apiLogin(CREDS.customer.email, CREDS.customer.password, "client");
  try {
    await ensurePaymentSettings(admin);
    const placed = await ok(
      customer.api.post("orders", {
        data: {
          items: [{ itemId, quantity: 2 }],
          paymentMethod: "BANK_TRANSFER",
          bankTransferAmount: "FULL",
          idempotencyKey: `demo-${Date.now()}-${Math.random().toString(36).slice(2)}`,
          shippingAddress: {
            fullName: "م. أحمد سمير",
            phone: "01098765432",
            street: "٢٢ شارع النزهة، مصر الجديدة",
            city: "القاهرة",
            governorate: "Cairo",
          },
        },
      }),
      "place order",
    );
    const order = placed.order ?? placed;
    await ok(
      customer.api.post(`orders/${order.id}/payment-receipt`, {
        data: { receiptUrl: await uploadReceipt(customer), reference: `DEMO-${Date.now()}` },
      }),
      "submit receipt",
    );
    await ok(admin.api.patch(`orders/${order.id}/deposit`, { data: { action: "CONFIRM" } }), "confirm transfer");
    const supplier = await apiLogin(SUPPLIER.email, SUPPLIER.password, "trader");
    try {
      for (let i = 0; i < 20; i++) {
        const res = await supplier.api.get(`orders/${order.id}`);
        if (res.ok()) {
          const own = await res.json();
          if (own.subOrders?.length) {
            await new Promise((r) => setTimeout(r, 1500));
            const note = sql(
              `select concat(n.title, '|~|', n.message) from notifications n join users u on u.id=n.userId where u.email='${SUPPLIER.email}' order by n.createdAt desc limit 1`,
            );
            const [title, message] = note.split("|~|");
            return { orderNumber: order.orderNumber as string, subOrderId: own.subOrders[0].id as string, title, message };
          }
        }
        await new Promise((r) => setTimeout(r, 1000));
      }
      throw new Error("the demo order was not assigned to the demo supplier");
    } finally {
      await supplier.api.dispose();
    }
  } finally {
    await admin.api.dispose();
    await customer.api.dispose();
  }
}

main().catch(async (err) => {
  console.error(err);
  await lastPage?.screenshot({ path: path.join(OUT, "failure.png") }).catch(() => undefined);
  console.error("URL", lastPage?.url());
  process.exit(1);
});
