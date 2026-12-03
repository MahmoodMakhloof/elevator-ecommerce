/**
 * Cabin factory demo: the platform creates and verifies the factory, the
 * factory sets up its company, WhatsApp and its price list (base price,
 * sizes, a price per material), changes prices later, receives a cabin order
 * on WhatsApp, accepts it, builds, ships and delivers it, and the platform
 * settles the deposit.
 *
 * Runs against the isolated stack (scripts/ci/browser-stack.sh up) with the
 * standard cabin catalogue seeded; never against production.
 */
import { chromium, type Page, type BrowserContext } from "@playwright/test";
import * as fs from "fs";
import * as path from "path";
import { execFileSync } from "child_process";
import { apiLogin, ok, uploadReceipt } from "../tests/money-flow-helpers";
import { CREDS } from "../tests/helpers";
import {
  chapter,
  click,
  demoContext,
  hideStage,
  pause,
  say,
  scrollBy,
  spotlight,
  summaryCard,
  type,
  whatsappPhone,
} from "./demo-kit";

const TRADER = process.env.TRADER_URL || "http://localhost:3002";
const ADMIN = process.env.ADMIN_URL || "http://localhost:3003";
const OUT = process.argv[2] || "demo-out/factory";
const MONTRA_NUMBER = "201000000000";

const FACTORY = {
  name: "م. هشام عبد الرحمن",
  email: `royal.cabins${process.env.DEMO_SUFFIX ?? ""}@example.com`,
  phone: "01155667788",
  password: "Royal@2026",
  company: "رويال لتصنيع الكبائن",
  address: "المنطقة الصناعية الثالثة، قطعة ٤٢",
  city: "العاشر من رمضان",
  governorate: "الشرقية",
};

/** What the factory prices on screen: the first material of each required group. */
const REQUIRED_GROUPS = ["WALL_MATERIAL", "CEILING_DESIGN", "FLOOR_MARBLE", "DOOR_STYLE", "CONTROL_PANEL"];

const adminCreds = {
  username: process.env.ADMIN_BASIC_AUTH_USER || "montra-e2e",
  password: process.env.ADMIN_BASIC_AUTH_PASS || "montra-e2e-not-a-secret",
};

function sql(query: string): string {
  return execFileSync(
    "docker",
    ["exec", process.env.DEMO_MYSQL_CONTAINER || "mysqltest", "mysql", "--default-character-set=utf8mb4", "-uroot", "-ptestroot", "-N", "-e", query, process.env.DEMO_DB || "montra_test_browser"],
    { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
  ).trim();
}

function requiredOptions(): { group: string; id: string; name: string; price: number }[] {
  const prices: Record<string, number> = {
    WALL_MATERIAL: 1450,
    CEILING_DESIGN: 1800,
    FLOOR_MARBLE: 950,
    DOOR_STYLE: 6500,
    CONTROL_PANEL: 4200,
  };
  return REQUIRED_GROUPS.map((code) => {
    const row = sql(
      `select o.id, o.nameAr from cabin_options o join cabin_option_groups g on g.id=o.groupId where g.code='${code}' and o.isActive=1 order by o.sortOrder limit 1`,
    );
    const [id, name] = row.split("\t");
    return { group: code, id, name, price: prices[code] };
  });
}

async function adminLogin(page: Page) {
  await page.goto(`${ADMIN}/login`);
  await page.locator("#email").fill(CREDS.admin.email);
  await page.locator("#password").fill(CREDS.admin.password);
  await page.getByRole("button", { name: "تسجيل الدخول" }).click();
  await page.waitForURL(/\/dashboard/, { timeout: 30_000 });
}

async function fakeWhatsApp(ctx: BrowserContext, state: { linked: boolean }) {
  await ctx.route("**/api/v1/trader/whatsapp/link-code", (route) =>
    route.fulfill({
      json: {
        code: "MONTRA-R4C8B2NV",
        expiresAt: new Date(Date.now() + 15 * 60_000).toISOString(),
        waLink: `https://wa.me/${MONTRA_NUMBER}?text=MONTRA-R4C8B2NV`,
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
        phone: state.linked ? `2${FACTORY.phone}` : null,
        notify: state.linked,
        linkedAt: state.linked ? new Date().toISOString() : null,
      },
    });
  });
}

/** Confirms whatever confirmation dialog is open with its non-cancel button. */
async function confirmDialog(page: Page, name?: string | RegExp) {
  const box = page.getByRole("alertdialog").or(page.getByRole("dialog")).last();
  await box.waitFor({ timeout: 10_000 });
  const btn = name ? box.getByRole("button", { name }) : box.getByRole("button").filter({ hasNotText: /إلغاء|تراجع|رجوع/ }).last();
  await click(page, btn.first());
  await box.waitFor({ state: "hidden", timeout: 20_000 }).catch(() => undefined);
}

let lastPage: Page | null = null;

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM_EXECUTABLE || undefined });
  const ctx = await demoContext(browser, OUT, { httpCredentials: adminCreds });
  const wa = { linked: false };
  await fakeWhatsApp(ctx, wa);
  const page = await ctx.newPage();
  lastPage = page;
  const options = requiredOptions();

  // ─── Intro ───────────────────────────────────────────────────────────────
  await page.goto(`${TRADER}/login`);
  await chapter(page, "دليل مصانع الكبائن", "إزاي تستقبل طلبات تصنيع كبائن من مونترا", "من أول ما نفتحلك الحساب لحد ما فلوسك توصلك", 5200);

  // ─── 1. The platform opens and verifies the account ──────────────────────
  await chapter(page, "الخطوة ١", "إحنا بنسجّل المصنع", "فريق مونترا بيعمل الحساب ويسلّمك الإيميل والباسورد");
  await adminLogin(page);
  await page.goto(`${ADMIN}/dashboard/cabin-manufacturers/new`);
  await page.locator("#name").waitFor();
  await say(page, "من لوحة الإدارة ← «مصانع الكبائن» ← «مصنع جديد»، الفريق بيكتب بيانات المصنع.", { step: "١" });
  await type(page, page.locator("#name"), FACTORY.name);
  await type(page, page.locator("#email"), FACTORY.email);
  await type(page, page.locator("#phone"), FACTORY.phone);
  await type(page, page.locator("#password"), FACTORY.password);
  await type(page, page.locator("#companyName"), FACTORY.company);
  await click(page, page.getByRole("button", { name: "إنشاء المصنع" }));
  await page.getByText("تم إنشاء مصنع الكبائن").first().waitFor({ timeout: 20_000 });
  const factoryId = sql(`select t.id from trader_profiles t join users u on u.id=t.userId where u.email='${FACTORY.email}'`);
  await page.goto(`${ADMIN}/dashboard/cabin-manufacturers/${factoryId}`);
  await page.getByText("حالة الظهور للعملاء").first().waitFor({ timeout: 20_000 });
  await say(page, "بعد مراجعة أوراق المصنع، الفريق بيوثّقه ويفعّله.", { step: "١" });
  const verify = page.getByRole("button", { name: "توثيق", exact: true });
  if (await verify.count()) {
    await click(page, verify.first());
    await page.getByText("تم توثيق المصنع").first().waitFor({ timeout: 15_000 }).catch(() => undefined);
  }
  const activate = page.getByRole("button", { name: "تفعيل", exact: true });
  if (await activate.count()) await click(page, activate.first(), 1500);
  await say(page, "كده المصنع جاهز. فاضل إنك تحط أسعارك عشان العملاء يبدأوا يشوفوك.", { step: "١" });

  // ─── 2. First login ──────────────────────────────────────────────────────
  await page.context().clearCookies();
  await page.goto(`${TRADER}/login`);
  await chapter(page, "الخطوة ٢", "أول دخول على البوابة", "trader.montralift.com — نفس بوابة الموردين");
  await say(page, "افتح trader.montralift.com واكتب الإيميل والباسورد اللي استلمتهم.", { step: "٢" });
  await type(page, page.locator("#email"), FACTORY.email);
  await type(page, page.locator("#password"), FACTORY.password);
  await click(page, page.getByRole("button", { name: "دخول", exact: true }));
  await page.waitForURL(/\/dashboard/, { timeout: 30_000 });
  await pause(page, 1500);
  await say(page, "دي «بوابة مصانع الكبائن»: العروض اللي مستنية ردك، الطلبات اللي في التصنيع، وحسابك مع المنصة.", { step: "٢" });

  // ─── 3. Company settings + WhatsApp ──────────────────────────────────────
  await chapter(page, "الخطوة ٣", "بيانات المصنع والواتساب", "عشان كل طلب جديد يوصلك على موبايلك فورًا");
  await page.goto(`${TRADER}/dashboard/settings`);
  await page.locator("#phone").waitFor();
  await say(page, "من «الإعدادات» ← «الشركة» كمّل العنوان وبيانات التواصل واحفظ.", { step: "٣" });
  await type(page, page.locator("#address"), FACTORY.address);
  await type(page, page.locator("#city"), FACTORY.city);
  await type(page, page.locator("#governorate"), FACTORY.governorate);
  await click(page, page.getByRole("button", { name: "حفظ التغييرات" }).first());
  await page.getByText("تم حفظ بيانات الشركة").first().waitFor({ timeout: 15_000 }).catch(() => undefined);
  await page.getByRole("tab", { name: "الإشعارات" }).click();
  await pause(page, 1000);
  await say(page, "ومن «الإشعارات» اضغط «ربط واتساب».", { step: "٣" });
  await click(page, page.getByRole("button", { name: "ربط واتساب" }));
  await page.getByText("MONTRA-R4C8B2NV").first().waitFor({ timeout: 15_000 });
  await spotlight(page, page.getByText("افتح واتساب").first(), 1800);
  await whatsappPhone(
    page,
    [
      { from: "me", text: "تفعيل إشعارات مونترا MONTRA-R4C8B2NV" },
      {
        from: "montra",
        text: `✅ تمام، رقمك اتربط بحساب «${FACTORY.company}» على مونترا.\nهيوصلك هنا إشعارات الطلبات أول بأول.\nلو عايز توقفها ابعت كلمة "إيقاف" في أي وقت.`,
      },
    ],
    "بتبعت الكود لرقم مونترا على واتساب، والرقم بيتربط بحساب المصنع في ثواني.",
  );
  wa.linked = true;
  await page.reload();
  await page.getByRole("tab", { name: "الإشعارات" }).click();
  await page.getByText("مربوط بالرقم").first().waitFor({ timeout: 15_000 });
  await say(page, "الواتساب اتربط. أي عرض تصنيع جديد هيوصلك عليه برسالة فيها لينك الطلب.", { step: "٣" });

  // ─── 4. The price list ───────────────────────────────────────────────────
  await chapter(page, "الخطوة ٤", "حط أسعارك", "سعر أساسي للكابينة، والمقاسات اللي بتعملها، وسعر كل خامة", 5000);
  await page.goto(`${TRADER}/dashboard/cabin-catalog`);
  await page.locator("#cabin-base-basePrice").waitFor({ timeout: 30_000 });
  await say(page, "«أسعار الكبائن» هي قايمة أسعارك. المنصة بتحسب منها سعر أي كابينة العميل يصممها، تلقائي.", { step: "٤" });
  await say(page, "الأول «الأساسيات والمقاسات»: سعر الكابينة الأساسي، وسعر المتر المكعب، والباب الزيادة.", { step: "٤", hold: 3200 });
  const base: Record<string, string> = {
    basePrice: "38000",
    pricePerCubicMeter: "2500",
    pricePerExtraDoor: "7500",
    leadTimeDays: "21",
    maxOpenOrders: "6",
  };
  for (const [name, value] of Object.entries(base)) {
    const input = page.locator(`#cabin-base-${name}`);
    if (await input.count()) await type(page, input, value);
  }
  await say(page, "وأقل وأكبر مقاس بتصنّعه، ومدة التصنيع، وأقصى عدد طلبات تقدر تشتغل عليهم في نفس الوقت.", { step: "٤" });
  const accepting = page.locator("#cabin-base-active");
  if ((await accepting.count()) && (await accepting.getAttribute("aria-checked")) !== "true") await click(page, accepting);

  await say(page, "وبعدين «أسعار الخامات والتشطيبات»: فعّل الخامة اللي بتقدّمها واكتب سعرها.", { step: "٤" });
  for (const o of options) {
    const sw = page.getByRole("switch", { name: `أقدّمها: ${o.name}` });
    if ((await sw.count()) && (await sw.first().getAttribute("aria-checked")) !== "true") await click(page, sw.first(), 400);
    const price = page.locator(`#cabin-price-${o.id}`);
    if (await price.count()) await type(page, price, String(o.price));
  }
  await say(page, "خلصت؟ اضغط «احفظ».", { step: "٤", hold: 2200 });
  await click(page, page.getByRole("button", { name: "حفظ", exact: true }).first());
  await page.getByText("تم حفظ أسعارك").first().waitFor({ timeout: 20_000 });
  await say(page, "اتحفظت. من دلوقتي أي عميل يصمم كابينة بالخامات دي، المصنع بتاعك هيظهرله بسعرك.", { step: "٤" });

  // ─── 5. Prices change ────────────────────────────────────────────────────
  await chapter(page, "الخطوة ٥", "الأسعار اتغيرت؟", "عدّل الرقم في نفس الصفحة واضغط احفظ. بيشتغل فورًا على العروض الجديدة", 5000);
  await page.reload();
  await page.locator("#cabin-base-basePrice").waitFor({ timeout: 30_000 });
  await say(page, "مثلًا الاستانلس غِلي: ادخل «أسعار الكبائن»، غيّر السعر، واحفظ.", { step: "٥" });
  const wall = page.locator(`#cabin-price-${options[0].id}`);
  await wall.scrollIntoViewIfNeeded();
  await type(page, wall, String(Math.round(options[0].price * 1.12)));
  await type(page, page.locator(`#cabin-price-${options[3].id}`), String(Math.round(options[3].price * 1.1)));
  await spotlight(page, page.getByRole("button", { name: "حفظ", exact: true }).first(), 1200);
  await click(page, page.getByRole("button", { name: "حفظ", exact: true }).first());
  await page.getByText("تم حفظ أسعارك").first().waitFor({ timeout: 20_000 });
  await say(page, "الطلبات اللي اتعملت قبل كده بتفضل بسعرها القديم. السعر الجديد بيتطبق على العروض الجاية بس.", { step: "٥" });

  // ─── 6. An offer arrives ─────────────────────────────────────────────────
  const order = await placeCabinOrder(options.map((o) => o.id));
  await chapter(page, "الخطوة ٦", "جالك عرض تصنيع!", "العميل صمم كابينته ودفع العربون، والمنصة بعتتلك العرض");
  await whatsappPhone(
    page,
    [
      {
        from: "montra",
        text: `🔔 *${order.title || "طلب تصنيع كابينة جديد"}*\n${order.message}\nhttps://trader.montralift.com/dashboard/cabin-orders`,
      },
    ],
    "العرض بيوصلك على الواتساب. ليك وقت محدد ترد فيه، وبعده بيتحوّل لمصنع تاني.",
    3200,
  );
  await page.goto(`${TRADER}/dashboard/cabin-orders`);
  await page.getByText("عروض بانتظار ردك").first().waitFor({ timeout: 30_000 });
  await pause(page, 1200);
  await say(page, "في «عروض وطلبات الكبائن» هتلاقي العرض: المقاسات والخامات وسعرك.", { step: "٦" });
  const detailLink = page.getByRole("link", { name: new RegExp(order.orderNumber) }).first();
  if (await detailLink.count()) {
    await click(page, detailLink);
    await pause(page, 1500);
    await say(page, "افتح العرض تشوف التصميم بالتفصيل: الخامات والتشطيبات، وحقك من الطلب، والعربون المحجوز عند المنصة.", { step: "٦" });
    await scrollBy(page, 420);
    await pause(page, 1500);
    await scrollBy(page, -420);
    await say(page, "بيانات العميل بتظهرلك بعد ما تقبل العرض.", { step: "٦" });
  }
  await click(page, page.getByRole("button", { name: "قبول العرض" }).first());
  await confirmDialog(page, "أيوه، اقبل العرض");
  await page.getByText(/تم قبول العرض/).first().waitFor({ timeout: 20_000 }).catch(() => undefined);
  await say(page, "قبلت العرض: الطلب دخل التصنيع، وبيانات العميل والتسليم ظهرت.", { step: "٦" });

  // ─── 7. Build, ship, deliver ─────────────────────────────────────────────
  await chapter(page, "الخطوة ٧", "التصنيع والشحن والتسليم", "تحدّث الحالة بزرار، والعميل بيتابع معاك");
  await page.goto(`${TRADER}/dashboard/cabin-orders/${order.id}`);
  await page.getByText(order.orderNumber).first().waitFor({ timeout: 30_000 });
  await pause(page, 1200);
  await say(page, "صفحة الطلب فيها «مراحل الطلب». أول ما الكابينة تخرج من المصنع اضغط «اتشحنت».", { step: "٧" });
  const start = page.getByRole("button", { name: "بدء التصنيع" });
  if (await start.count()) {
    await click(page, start.first());
    await confirmDialog(page).catch(() => undefined);
    await pause(page, 1200);
  }
  await click(page, page.getByRole("button", { name: "تم الشحن" }).first());
  await confirmDialog(page).catch(() => undefined);
  await pause(page, 1500);
  await say(page, "ولما العميل يستلم ويدفع الباقي، اضغط «اتسلّمت للعميل».", { step: "٧" });
  await click(page, page.getByRole("button", { name: "تم التسليم للعميل" }).first());
  await confirmDialog(page).catch(() => undefined);
  await pause(page, 1500);
  await say(page, "الطلب اتقفل كـ«اتسلّم».", { step: "٧" });

  // ─── 8. Settlement ───────────────────────────────────────────────────────
  await chapter(page, "الخطوة ٨", "التسوية مع المنصة", "العربون المحجوز بيتحوّل لك بعد خصم عمولة المنصة");
  await page.goto(`${TRADER}/dashboard/balance`);
  await pause(page, 2000);
  await say(page, "«الحساب مع المنصة»: المنصة عليها لك كام، وعليك كام، وكل حركة بتاريخها.", { step: "٨" });

  await adminLogin(page);
  await page.goto(`${ADMIN}/dashboard/cabin-orders/${order.id}`);
  await page.getByRole("button", { name: "تسوية للمصنع" }).first().waitFor({ timeout: 30_000 });
  await say(page, "من ناحية المنصة: الفريق بيحوّلك العربون بعد خصم العمولة ويسجّل رقم التحويل.", { step: "٨" });
  await click(page, page.getByRole("button", { name: "تسوية للمصنع" }).first());
  await pause(page, 1500);
  await type(page, page.locator("#settle-ref"), "INSTA-77310");
  await click(page, page.getByRole("button", { name: "تأكيد التسوية" }));
  await page.getByText("تمت تسوية العربون للمصنع").first().waitFor({ timeout: 20_000 }).catch(() => undefined);
  await pause(page, 1500);

  await page.goto(`${TRADER}/dashboard/balance`);
  await pause(page, 2000);
  await say(page, "وفي البوابة عندك: التحويل ظاهر بالمبلغ ورقم العملية في «حركة الحساب».", { step: "٨" });
  const ledger = page.getByText("حركة الحساب").first();
  if (await ledger.count()) {
    await ledger.scrollIntoViewIfNeeded();
    await scrollBy(page, 200);
    await pause(page, 3000);
  }

  await summaryCard(page, "ملخص", [
    "مونترا بتسجّل المصنع وتوثّقه وتسلّمك الإيميل والباسورد",
    "كمّل بيانات المصنع واربط الواتساب",
    "حط سعرك الأساسي والمقاسات وسعر كل خامة",
    "الأسعار اتغيرت؟ عدّل في نفس الصفحة واضغط احفظ",
    "العرض يوصلك على الواتساب ← اقبله ← اتشحنت ← اتسلّمت",
    "العربون بيتحوّل لك بعد خصم العمولة ومتسجّل في «الحساب مع المنصة»",
  ]);
  await hideStage(page);

  const video = page.video();
  await ctx.close();
  await browser.close();
  fs.renameSync(await video!.path(), path.join(OUT, "raw.webm"));
  console.log("RAW", path.join(OUT, "raw.webm"));
}

/** A customer designs a standard cabin with the priced options, submits it and pays the deposit; finance confirms it. */
async function placeCabinOrder(optionIds: string[]) {
  const admin = await apiLogin(CREDS.admin.email, CREDS.admin.password, "admin");
  const customer = await apiLogin(CREDS.customer.email, CREDS.customer.password, "client");
  try {
    const design = await ok(
      customer.api.post("cabin/designs", {
        data: {
          widthMm: 1400,
          depthMm: 1100,
          heightMm: 2200,
          doorPlacements: [{ wall: "FRONT", offsetMm: 250, widthMm: 900 }],
          optionIds,
        },
      }),
      "create design",
    );
    const submitted = await ok(
      customer.api.post(`cabin/designs/${design.id}/submit`, {
        data: {
          notes: "عمارة سكنية ١٠ أدوار",
          shippingAddress: {
            fullName: "م. أحمد سمير",
            phone: "01098765432",
            street: "٢٢ شارع النزهة، مصر الجديدة",
            city: "القاهرة",
            governorate: "Cairo",
          },
        },
      }),
      "submit design",
    );
    const order = submitted.order ?? submitted;
    await ok(
      customer.api.post(`cabin/orders/${order.id}/deposit-receipt`, {
        data: { receiptUrl: await uploadReceipt(customer), reference: `CAB-${Date.now()}` },
      }),
      "deposit receipt",
    );
    await ok(admin.api.patch(`admin/cabin/orders/${order.id}/confirm-deposit`), "confirm deposit");
    // The exact notification the factory was sent (the WhatsApp message mirrors it).
    let note = "";
    for (let i = 0; i < 15 && !note; i++) {
      note = sql(
        `select concat(n.title, '|~|', n.message) from notifications n join trader_profiles t on t.id=n.traderId join users u on u.id=t.userId where u.email='${FACTORY.email}' and n.title like '%كابينة%' order by n.createdAt desc limit 1`,
      );
      if (!note) await new Promise((r) => setTimeout(r, 1000));
    }
    const [title, message] = note.split("|~|");
    return { id: order.id as string, orderNumber: order.orderNumber as string, title, message };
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
