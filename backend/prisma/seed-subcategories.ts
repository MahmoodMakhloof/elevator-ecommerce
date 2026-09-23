/**
 * seed-subcategories.ts
 * ---------------------
 * Gives the four main categories that shipped WITHOUT any children a set of
 * real leaf sub-categories, and files the products that were sitting directly
 * on those mains under the right leaf.
 *
 * Why this exists
 * ---------------
 * The catalog taxonomy is exactly two levels deep and every product (and every
 * approved item request) must hang off a LEAF — `assertIsSubCategory` in
 * `src/common/category.util.ts` rejects a main category. Four mains had no
 * children at all:
 *
 *   safety-equipment «معدات السلامة»   cables «كابلات»
 *   rails «قضبان»                      accessories «إكسسوارات»
 *
 * A supplier who picked one of them in the item-request form could never have
 * the request approved: there was literally no valid leaf to approve it onto.
 *
 * Where the names come from (evidence, not invention)
 * ---------------------------------------------------
 * 1. The real curated catalog taxonomy shipped in
 *    `catalog-data/excel/montra-catalog.xlsx` (sheet `Categories`, 9 mains /
 *    43 leaves). Its Arabic wording is the Egyptian lift-trade vocabulary the
 *    storefront already uses, so every leaf below mirrors an existing curated
 *    leaf where one covers the same goods:
 *      governors-and-safety-gear «منظمات سرعة وبراشوت», photocells-and-light-curtains
 *      «فوتوسيل وستائر ضوئية», steel-wire-ropes «حبال صلب», travelling-cables
 *      «كابلات مرنة», wires-and-rolls «أسلاك ولفات», terminals-and-trunking
 *      «روزتات وترنكات», guide-rails «الدلائل», rail-brackets-and-fishplates
 *      «سبورتينات وفلانشات», guide-shoes-and-liners «كراسي الحركة وحشواتها»,
 *      call-stations-and-cops «بوتونيرات ولوحات طلبات», push-buttons-and-indicators
 *      «أزرار ومبينات», emergency-rescue-devices «أجهزة الإنقاذ والطوارئ»,
 *      cabin-accessories «ملحقات الكابينة».
 * 2. The products actually sitting on the four mains today (see `seed.ts`):
 *    suspension cables 8/10/12mm, a travelling cable, a compensation chain,
 *    T70/T89/T127 guide rails, a rail-bracket set, progressive + instantaneous
 *    safety gear, an overspeed governor, oil and spring buffers, car/landing
 *    operating panels, an alarm bell, a position encoder, a VVVF door operator,
 *    a light curtain, an ARD, a floor indicator, a counterweight guide shoe and
 *    a car-top inspection box. Every leaf below has at least one of those, or
 *    mirrors a curated leaf for goods suppliers demonstrably sell.
 *
 * Slugs are deliberately NOT the curated slugs: `slug` is globally unique, so
 * reusing e.g. `travelling-cables` would silently re-parent the curated leaf on
 * any database that carries both taxonomies. Every slug here is new, and the
 * seeder refuses to touch a slug that already exists under a different parent.
 *
 * Idempotent + safe to re-run in production:
 *   - creates a leaf only when its slug is absent; otherwise leaves the row
 *     alone except for re-attaching it to the right parent when it is already
 *     the child of that same parent (no silent re-parenting — see above);
 *   - a main whose slug does not exist is skipped with a warning, so this is a
 *     no-op on databases that only carry the curated taxonomy;
 *   - items are moved only when they sit DIRECTLY on one of the four mains and
 *     exactly one rule matches. Anything ambiguous is left where it is and
 *     reported.
 *
 * Run (against whatever DATABASE_URL points at):
 *   npx ts-node prisma/seed-subcategories.ts
 * or, from a built image (see docs/catalog asset seeding):
 *   node dist/prisma/seed-subcategories.js
 */
import { PrismaClient } from "@prisma/client";

export interface SubCategorySeed {
  slug: string;
  name: string;
  nameAr: string;
  description: string;
  descriptionAr: string;
  /**
   * English name patterns for the products that belong here. Checked against
   * `Item.name` first; `arPatterns` is only consulted when no English rule of
   * ANY leaf matched, so an Arabic-only catalog still lands correctly.
   */
  patterns: RegExp[];
  arPatterns?: RegExp[];
}

export interface MainCategorySeed {
  /** Main category slug — skipped when the database has no such row. */
  slug: string;
  children: SubCategorySeed[];
}

export const SUB_CATEGORIES: MainCategorySeed[] = [
  {
    slug: "safety-equipment",
    children: [
      {
        slug: "safety-gear-brakes",
        name: "Safety Gear & Brakes",
        nameAr: "براشوت وفرامل أمان",
        description: "Progressive and instantaneous safety gear and car brakes",
        descriptionAr: "براشوت تدريجي وفوري وفرامل الكابينة",
        patterns: [/\bsafety gear\b/i, /\bprogressive\b.*\bgear\b/i],
        arPatterns: [/براشوت/, /جهاز أمان (تدريجي|فوري)/],
      },
      {
        slug: "overspeed-governors",
        name: "Overspeed Governors",
        nameAr: "منظمات السرعة",
        description: "Overspeed governors, tension weights and governor ropes",
        descriptionAr: "منظمات السرعة وأثقال الشد وحبال المنظم",
        patterns: [/\bgovernor\b/i, /\boverspeed\b/i],
        arPatterns: [/منظم السرعة/, /منظمات السرعة/],
      },
      {
        slug: "buffers-and-shock-absorbers",
        name: "Buffers & Shock Absorbers",
        nameAr: "مخمدات الصدمات (البفر)",
        description: "Oil and spring buffers for car and counterweight pits",
        descriptionAr: "مخمدات زيتية ونابضية لقاع البئر للكابينة والتقل",
        patterns: [/\bbuffer\b/i, /\bshock absorber\b/i],
        arPatterns: [/مخمد/, /بفر/],
      },
      {
        slug: "safety-switches-and-photocells",
        name: "Safety Switches & Photocells",
        nameAr: "مفاتيح الأمان والفوتوسيل",
        description: "Light curtains, photocells, limit and magnetic safety switches",
        descriptionAr: "ستائر ضوئية وفوتوسيل ونهايات مشوار ومفاتيح مغناطيسية",
        patterns: [/\blight curtain\b/i, /\bphoto ?cell\b/i, /\blimit switch\b/i, /\bmagnetic switch\b/i],
        arPatterns: [/ستارة ضوئية/, /فوتوسيل/, /نهاية مشوار/],
      },
    ],
  },
  {
    slug: "cables",
    children: [
      {
        slug: "suspension-ropes",
        name: "Steel Suspension Ropes",
        nameAr: "حبال التعليق الفولاذية",
        description: "Steel suspension ropes in the common 8, 10 and 12mm diameters",
        descriptionAr: "حبال تعليق فولاذية بالمقاسات المتداولة ٨ و١٠ و١٢ مم",
        patterns: [/\bsuspension (cable|rope)\b/i, /\bsteel wire rope\b/i],
        arPatterns: [/(كابل|حبل) تعليق/],
      },
      {
        slug: "flat-travelling-cables",
        name: "Flat Travelling Cables",
        nameAr: "الكابلات المرنة (الترافيل)",
        description: "Flat travelling cables running between the car and the shaft",
        descriptionAr: "كابلات مرنة بين الكابينة والبئر بعدد نوى مختلف",
        patterns: [/\btravell?ing cable\b/i, /\bflat cable\b/i],
        arPatterns: [/كابل (متحرك|مرن)/],
      },
      {
        slug: "compensation-chains",
        name: "Compensation Chains & Ropes",
        nameAr: "سلاسل وحبال التعويض",
        description: "Compensation chains and ropes that balance the rope weight",
        descriptionAr: "سلاسل وحبال التعويض اللي بتوازن وزن الحبال",
        patterns: [/\bcompensation (chain|rope)\b/i],
        arPatterns: [/سلسلة تعويض/, /حبل تعويض/],
      },
      {
        slug: "wiring-and-trunking",
        name: "Wiring & Trunking",
        nameAr: "أسلاك وترنكات",
        description: "Wiring rolls, terminals and trunking for shaft and panel wiring",
        descriptionAr: "لفات أسلاك وروزتات وترنكات لتوصيلات البئر واللوحة",
        patterns: [/\btrunking\b/i, /\bwire roll\b/i, /\bterminal block\b/i],
        arPatterns: [/ترنك/, /لفة سلك/, /روزتة/],
      },
    ],
  },
  {
    slug: "rails",
    children: [
      {
        slug: "guide-rail-profiles",
        name: "Guide Rail Profiles",
        nameAr: "قضبان التوجيه (الدلائل)",
        description: "Machined guide rail profiles — T70, T89, T127 and similar",
        descriptionAr: "دلائل مشغولة بمقاسات T70 وT89 وT127 وما شابه",
        patterns: [/\bguide rail\b/i, /\brail t\d/i],
        arPatterns: [/قضيب توجيه/, /دليل حركة/],
      },
      {
        slug: "rail-brackets-and-fixings",
        name: "Rail Brackets & Fixings",
        nameAr: "سبورتينات ومثبتات القضبان",
        description: "Rail brackets, beams, bolts and the fixings that hold rails to the shaft",
        descriptionAr: "سبورتينات وكمرات ومسامير تثبيت الدلائل في البئر",
        patterns: [/\brail bracket/i, /\bbracket set\b/i],
        arPatterns: [/حوامل قضيب/, /سبورتين/],
      },
      {
        slug: "rail-joints-and-fishplates",
        name: "Rail Joints & Fishplates",
        nameAr: "وصلات وفلانشات القضبان",
        description: "Fishplates and joint plates splicing one rail length to the next",
        descriptionAr: "فلانشات ووصلات بين طول الدليل والتاني",
        patterns: [/\bfishplate\b/i, /\brail joint\b/i],
        arPatterns: [/فلانشة/, /وصلة قضيب/],
      },
      {
        slug: "rail-guide-shoes",
        name: "Guide Shoes & Liners",
        nameAr: "كراسي الحركة وحشواتها",
        description: "Sliding and roller guide shoes with their liners, for car and counterweight",
        descriptionAr: "كراسي حركة سحب أو عجل مع حشواتها للكابينة والتقل",
        patterns: [/\bguide shoe\b/i, /\bshoe liner\b/i],
        arPatterns: [/(حذاء|كرسي) (توجيه|حركة)/],
      },
    ],
  },
  {
    slug: "accessories",
    children: [
      {
        slug: "operating-panels",
        name: "Operating Panels (COP & LOP)",
        nameAr: "بوتونيرات ولوحات الطلبات",
        description: "Car operating panels and landing operating panels",
        descriptionAr: "لوحات تشغيل الكابينة ولوحات طلبات الأدوار",
        patterns: [/\boperating panel\b/i, /\b(cop|lop)\b/i, /\bcall station\b/i],
        arPatterns: [/لوحة تشغيل/, /بوتونير/],
      },
      {
        slug: "indicators-and-displays",
        name: "Indicators & Displays",
        nameAr: "مبينات وشاشات الأدوار",
        description: "Floor indicators, LED and LCD displays and arrival arrows",
        descriptionAr: "مبينات الأدوار وشاشات LED وLCD وأسهم الاتجاه",
        patterns: [/\bindicator\b/i, /\bdisplay\b/i],
        arPatterns: [/مؤشر الطابق/, /شاشة/, /مبين/],
      },
      {
        slug: "door-operators",
        name: "Door Operators",
        nameAr: "مشغلات الأبواب",
        description: "VVVF and conventional car door operators and their accessories",
        descriptionAr: "مشغلات باب الكابينة VVVF والعادية وملحقاتها",
        patterns: [/\bdoor operator\b/i],
        arPatterns: [/مشغل الباب/],
      },
      {
        slug: "emergency-and-rescue-devices",
        name: "Emergency & Rescue Devices",
        nameAr: "أجهزة الطوارئ والإنقاذ",
        description: "ARD rescue devices, alarm bells and emergency intercoms",
        descriptionAr: "أجهزة الإنقاذ الأوتوماتيكي وأجراس الإنذار وأنظمة النداء",
        patterns: [/\brescue device\b/i, /\bard\b/i, /\balarm bell\b/i, /\bintercom\b/i],
        arPatterns: [/جهاز الإنقاذ/, /جرس إنذار/],
      },
      {
        slug: "sensors-and-encoders",
        name: "Sensors & Encoders",
        nameAr: "حساسات وإنكودرات",
        description: "Position encoders, levelling sensors and shaft position readers",
        descriptionAr: "إنكودرات الموضع وحساسات التسوية وقراءة موضع الكابينة",
        patterns: [/\bencoder\b/i, /\bsensor\b/i],
        arPatterns: [/مشفر الموضع/, /حساس/],
      },
      {
        slug: "car-and-shaft-accessories",
        name: "Car & Shaft Accessories",
        nameAr: "ملحقات الكابينة والبئر",
        description: "Inspection boxes, shaft lighting, handrails and other cabin fittings",
        descriptionAr: "صناديق الفحص وإنارة البئر والمساكات وباقي تجهيزات الكابينة",
        patterns: [/\binspection box\b/i, /\bhandrail\b/i, /\bshaft light/i],
        arPatterns: [/صندوق فحص/, /مساكة/],
      },
    ],
  },
];

export interface SubCategorySeedReport {
  createdCategories: string[];
  existingCategories: string[];
  missingMains: string[];
  /** Slugs that already exist somewhere else in the tree — never re-parented. */
  conflictingSlugs: string[];
  movedItems: number;
  /** Items left on a main because no rule, or more than one rule, matched. */
  unmatchedItems: Array<{ id: string; name: string; main: string }>;
}

/** Pick the single leaf that claims this product, or null when it is ambiguous. */
export function classify(
  name: string,
  nameAr: string | null | undefined,
  children: SubCategorySeed[],
): SubCategorySeed | null {
  const byEnglish = children.filter((c) => c.patterns.some((p) => p.test(name)));
  if (byEnglish.length === 1) return byEnglish[0];
  if (byEnglish.length > 1) return null;

  const haystack = `${nameAr ?? ""} ${name}`;
  const byArabic = children.filter((c) => (c.arPatterns ?? []).some((p) => p.test(haystack)));
  return byArabic.length === 1 ? byArabic[0] : null;
}

export async function applySubCategories(prisma: PrismaClient): Promise<SubCategorySeedReport> {
  console.log("🗂️  Filling in the missing catalog sub-categories...\n");
  const report: SubCategorySeedReport = {
    createdCategories: [],
    existingCategories: [],
    missingMains: [],
    conflictingSlugs: [],
    movedItems: 0,
    unmatchedItems: [],
  };

  // Pass 1 — create the leaves.
  const mains: Array<{ slug: string; id: string }> = [];
  const leafIdBySlug = new Map<string, string>();
  const usable: SubCategorySeed[] = [];

  for (const main of SUB_CATEGORIES) {
    const parent = await prisma.category.findUnique({ where: { slug: main.slug } });
    if (!parent) {
      report.missingMains.push(main.slug);
      console.warn(`  ⚠️  no category with slug "${main.slug}" — skipped`);
      continue;
    }
    if (parent.parentId) {
      report.missingMains.push(main.slug);
      console.warn(`  ⚠️  "${main.slug}" is not a main category — skipped`);
      continue;
    }
    mains.push({ slug: main.slug, id: parent.id });
    console.log(`  ${parent.nameAr || parent.name} (${main.slug})`);

    // Existing children keep their own order; new leaves continue after them.
    let order = await prisma.category.count({ where: { parentId: parent.id } });

    for (const child of main.children) {
      const existing = await prisma.category.findUnique({ where: { slug: child.slug } });
      if (existing) {
        if (existing.parentId !== parent.id) {
          // Somebody else owns this slug. Re-parenting it would move a live
          // category out from under its main — refuse instead.
          report.conflictingSlugs.push(child.slug);
          console.warn(`    ⚠️  "${child.slug}" already exists under another parent — left untouched`);
          continue;
        }
        report.existingCategories.push(child.slug);
        leafIdBySlug.set(child.slug, existing.id);
        usable.push(child);
        console.log(`    · ${child.slug} (already there)`);
        continue;
      }
      const created = await prisma.category.create({
        data: {
          name: child.name,
          nameAr: child.nameAr,
          slug: child.slug,
          description: child.description,
          descriptionAr: child.descriptionAr,
          parentId: parent.id,
          isActive: true,
          order: ++order,
        },
      });
      report.createdCategories.push(child.slug);
      leafIdBySlug.set(child.slug, created.id);
      usable.push(child);
      console.log(`    ✅ ${child.slug} — ${child.nameAr}`);
    }
  }

  // Pass 2 — re-file whatever is still sitting directly on one of the mains.
  // Matching runs across ALL the new leaves, not just the ones under the item's
  // current main: a light curtain filed under «إكسسوارات» belongs with the
  // safety switches, the way the curated taxonomy files it.
  for (const main of mains) {
    const stranded = await prisma.item.findMany({
      where: { categoryId: main.id },
      select: { id: true, name: true, nameAr: true },
    });
    for (const item of stranded) {
      const target = classify(item.name, item.nameAr, usable);
      const targetId = target && leafIdBySlug.get(target.slug);
      if (!target || !targetId) {
        report.unmatchedItems.push({ id: item.id, name: item.name, main: main.slug });
        continue;
      }
      await prisma.item.update({ where: { id: item.id }, data: { categoryId: targetId } });
      report.movedItems++;
      console.log(`  → "${item.name}" moved to ${target.slug}`);
    }
  }

  console.log(
    `\n✅ Sub-categories created: ${report.createdCategories.length}` +
      `, already present: ${report.existingCategories.length}` +
      `, items re-filed: ${report.movedItems}`,
  );
  if (report.unmatchedItems.length) {
    console.warn(`⚠️  ${report.unmatchedItems.length} item(s) left on a main category (no single match):`);
    for (const item of report.unmatchedItems) console.warn(`    - ${item.name} (${item.main})`);
  }
  if (report.conflictingSlugs.length) {
    console.warn(`⚠️  slug conflicts (not touched): ${report.conflictingSlugs.join(", ")}`);
  }
  if (report.missingMains.length) {
    console.warn(`ℹ️  mains not present in this database: ${report.missingMains.join(", ")}`);
  }
  return report;
}

// Standalone: npx ts-node prisma/seed-subcategories.ts
if (require.main === module) {
  const prisma = new PrismaClient();
  applySubCategories(prisma)
    .catch((e) => {
      console.error(e);
      process.exit(1);
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
