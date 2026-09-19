"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Stat } from "@/components/ui/stat";
import { SectionHeader } from "@/components/ui/section-header";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { ProductGrid } from "@/components/product/ProductGrid";
import { HeroBannerSlider } from "@/components/home/HeroBannerSlider";
import { apiClient } from "@/lib/api/client";
import { useI18n } from "@/lib/i18n";
import { localizeCity, localizeAttributeValue } from "@/lib/i18n/labels";
import {
  ArrowRight,
  Star,
  Users,
  Package,
  FileText,
  Zap,
  Clock,
  CheckCircle2,
  ChevronRight,
  Settings,
  Check,
  Search,
  Layers,
  BadgeCheck,
  Boxes,
  Tag,
  ShieldCheck,
  RotateCcw,
} from "lucide-react";
import type { Item, TraderProfile, Category } from "@/lib/types";
import { categoryPath } from "@/lib/seo/site";

interface HomeContentProps {
  banners: Array<{
    id: string;
    title: string;
    description?: string;
    image: string;
    link?: string;
  }>;
  featuredItems: Item[];
  featuredTraders: TraderProfile[];
}

const fadeUp = {
  initial: { opacity: 0, y: 12 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: "-60px" },
  transition: { duration: 0.4, ease: "easeOut" as const },
};

export function HomeContent({
  banners,
  featuredItems,
  featuredTraders,
}: HomeContentProps) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const [categories, setCategories] = useState<Category[]>([]);
  const [loadingCategories, setLoadingCategories] = useState(true);
  const [categoriesError, setCategoriesError] = useState(false);
  const [search, setSearch] = useState("");

  const stats = [
    { value: "250+", label: t.home.stats.suppliers, icon: Users },
    { value: "12k+", label: t.home.stats.parts, icon: Package },
    { value: "24h", label: t.home.stats.turnaround, icon: Clock },
  ];

  const entryCards = [
    {
      href: "/items",
      icon: Package,
      title: t.home.hero2.shopParts,
      desc: t.home.hero2.shopPartsDesc,
    },
    {
      href: "/projects/new",
      icon: FileText,
      title: t.home.hero2.startProject,
      desc: t.home.hero2.startProjectDesc,
    },
    {
      href: "/design-cabin",
      icon: Boxes,
      title: t.home.hero2.designCabin,
      desc: t.home.hero2.designCabinDesc,
    },
  ];

  const howItWorksSteps = [
    {
      icon: FileText,
      title: t.home.howItWorks.step1.title,
      description: t.home.howItWorks.step1.description,
    },
    {
      icon: Zap,
      title: t.home.howItWorks.step2.title,
      description: t.home.howItWorks.step2.description,
    },
    {
      icon: Users,
      title: t.home.howItWorks.step3.title,
      description: t.home.howItWorks.step3.description,
    },
    {
      icon: CheckCircle2,
      title: t.home.howItWorks.step4.title,
      description: t.home.howItWorks.step4.description,
    },
  ];

  // B2B value pillars — written for installation & maintenance companies.
  // Source of truth: docs/MARKETING_PILLARS.md (instant pricing → one-stop →
  // authenticity → guarantee). Inline ar/en copy per design contract (no
  // edits to the shared translations.ts).
  const benefits = [
    {
      icon: Tag,
      title: locale === "ar" ? "اعرف السعر فورًا" : "Instant, fair pricing",
      description:
        locale === "ar"
          ? "سعر كل قطعة قدّامك على طول — سعر واحد عادل للجميع. تسعّر لعميلك في ثواني وتقفل الصفقة قبل ما يطير."
          : "Every part's price is right there — one fair price for everyone. Quote your client in seconds and close the deal before they walk.",
    },
    {
      icon: Layers,
      title: locale === "ar" ? "كل حاجة في مكان واحد" : "Everything in one place",
      description:
        locale === "ar"
          ? "من القطعة الواحدة لحد المصعد الكامل. مش لاقي القطعة عند مورد؟ مونترا بتجمّعها لك من أكتر من مورد في عرض واحد."
          : "From a single part to a whole elevator. Can't find it at one supplier? Montra combines it across suppliers into one offer.",
    },
    {
      icon: ShieldCheck,
      title: locale === "ar" ? "قطع أصلية… سمعتك في أمان" : "Genuine parts, safe reputation",
      description:
        locale === "ar"
          ? "موردون متحقَّق منهم، وقطع الأمان الحساسة بإثبات مصدر. اللي بتركّبه بيحمي عميلك — وبيحمي اسمك."
          : "Verified suppliers, with proof-of-source on safety-critical parts. What you install protects your client — and your name.",
    },
    {
      icon: RotateCcw,
      title: locale === "ar" ? "اطلب وانت مطمّن" : "Order with confidence",
      description:
        locale === "ar"
          ? "ضمان استبدال واسترجاع، دفع عند الاستلام، وفلوس الطلبات الكبيرة محفوظة لحد ما توصلك."
          : "Replace-and-return guarantee, cash on delivery, and your money on large orders held safe until it arrives.",
    },
  ];

  const loadCategories = async () => {
    setLoadingCategories(true);
    setCategoriesError(false);
    try {
      const data = await apiClient.getCategories();
      setCategories(data);
    } catch (error) {
      console.error("Failed to fetch categories:", error);
      setCategoriesError(true);
    } finally {
      setLoadingCategories(false);
    }
  };

  useEffect(() => {
    loadCategories();
  }, []);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = search.trim();
    router.push(q ? `/items?search=${encodeURIComponent(q)}` : "/items");
  };

  return (
    <div className="bg-background">
      {/* ============================ HERO ============================ */}
      {/* Admin-managed banner slider whenever banners exist — shown to
          visitors and logged-in customers alike; static hero fallback when
          there are no banners. Everything that used to live in a logged-in
          "welcome band" (search, my orders/projects, design cabin) already
          lives in the header and the hero's entry pills, so no band here. */}
      {banners.length > 0 && <HeroBannerSlider banners={banners} />}
      {banners.length === 0 && (
      <section className="relative overflow-hidden bg-ink text-ink-foreground">
        {/* blueprint motif + tasteful luminosity */}
        <div className="pointer-events-none absolute inset-0 blueprint-grid opacity-60" />
        <div className="pointer-events-none absolute -top-32 h-[28rem] w-[28rem] rounded-full bg-electric/20 blur-3xl start-[-6rem]" />
        <div className="pointer-events-none absolute bottom-[-10rem] h-[26rem] w-[26rem] rounded-full bg-primary/25 blur-3xl end-[-6rem]" />

        <div className="container relative z-10 mx-auto grid items-center gap-12 px-4 py-20 sm:px-6 md:py-28 lg:grid-cols-12 lg:px-8">
          {/* Copy column */}
          <div className="lg:col-span-7">
            <motion.div {...fadeUp}>
              <Badge
                variant="outline"
                className="mb-5 border-ink-foreground/20 bg-ink-foreground/10 text-ink-foreground backdrop-blur-sm"
              >
                <Zap className="h-3 w-3" />
                {t.home.hero.badge}
              </Badge>
            </motion.div>

            <motion.h1
              {...fadeUp}
              transition={{ ...fadeUp.transition, delay: 0.05 }}
              className="text-balance text-4xl font-bold leading-[1.08] tracking-tight md:text-5xl lg:text-6xl"
            >
              {t.home.hero.title}
            </motion.h1>

            <motion.p
              {...fadeUp}
              transition={{ ...fadeUp.transition, delay: 0.1 }}
              className="mt-5 max-w-xl text-base leading-relaxed text-ink-foreground/75 md:text-lg"
            >
              {t.home.hero.description}
            </motion.p>

            {/* Prominent search */}
            <motion.form
              {...fadeUp}
              transition={{ ...fadeUp.transition, delay: 0.15 }}
              onSubmit={handleSearch}
              className="mt-8 flex max-w-xl flex-col gap-2.5 sm:flex-row"
              role="search"
            >
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground start-3.5" />
                <Input
                  type="search"
                  id="home-hero-search"
                  name="home-hero-search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t.items.searchPlaceholder}
                  aria-label={t.items.searchPlaceholder}
                  className="h-12 ps-11 text-base shadow-md"
                />
              </div>
              <Button type="submit" size="xl" variant="electric" className="shrink-0">
                <Search className="h-5 w-5" />
                {t.common.search}
              </Button>
            </motion.form>

            {/* Entry cards */}
            <motion.div
              {...fadeUp}
              transition={{ ...fadeUp.transition, delay: 0.2 }}
              className="mt-6 grid gap-3 sm:grid-cols-3"
            >
              {entryCards.map((card) => {
                const Icon = card.icon;
                return (
                  <Link
                    key={card.href}
                    href={card.href}
                    className="group rounded-lg border border-ink-foreground/12 bg-ink-foreground/[0.06] p-4 backdrop-blur-sm transition-colors hover:border-electric/50 hover:bg-ink-foreground/10"
                  >
                    <Icon className="h-5 w-5 text-electric" />
                    <p className="mt-2.5 text-sm font-semibold text-ink-foreground">
                      {card.title}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-ink-foreground/65">
                      {card.desc}
                    </p>
                  </Link>
                );
              })}
            </motion.div>

            {/* Trust strip */}
            <motion.div
              {...fadeUp}
              transition={{ ...fadeUp.transition, delay: 0.25 }}
              className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-ink-foreground/70"
            >
              {[
                t.home.hero2.trustVerified,
                t.home.hero2.trustSecure,
                t.home.hero2.trustRegion,
              ].map((item) => (
                <span key={item} className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-success" />
                  {item}
                </span>
              ))}
            </motion.div>
          </div>

          {/* Trust stats column */}
          <motion.div
            {...fadeUp}
            transition={{ ...fadeUp.transition, delay: 0.2 }}
            className="lg:col-span-5"
          >
            <div className="grid grid-cols-3 gap-3 lg:grid-cols-1 lg:gap-4">
              {stats.map((stat) => {
                const Icon = stat.icon;
                return (
                  <Stat
                    key={stat.label}
                    value={stat.value}
                    label={stat.label}
                    icon={<Icon />}
                    className="border-ink-foreground/10 bg-ink-foreground/[0.06] backdrop-blur-sm [&>div>span:first-child]:text-ink-foreground/70 [&>div_span.text-3xl]:text-ink-foreground"
                  />
                );
              })}
            </div>
          </motion.div>
        </div>
      </section>
      )}

      {/* ============================ CATEGORIES ============================ */}
      <section className="py-16 md:py-20">
        <div className="container mx-auto px-4 sm:px-6 lg:px-8">
          <SectionHeader
            align="center"
            eyebrow={t.home.categories.badge}
            title={t.home.categories.title}
            description={t.home.categories.description}
            className="mx-auto mb-10 max-w-2xl"
          />

          {loadingCategories ? (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <Card key={i} className="overflow-hidden">
                  <Skeleton className="h-44 w-full rounded-none" />
                  <CardContent className="p-5">
                    <Skeleton className="mb-2 h-5 w-3/4" />
                    <Skeleton className="h-4 w-1/2" />
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : categoriesError ? (
            <ErrorState
              className="mx-auto max-w-md"
              title={locale === "ar" ? "تعذر تحميل الفئات" : "Couldn't load categories"}
              onRetry={loadCategories}
            />
          ) : categories.length === 0 ? (
            <EmptyState
              className="mx-auto max-w-md"
              icon={<Layers />}
              title={locale === "ar" ? "لا توجد فئات بعد" : "No categories yet"}
              description={
                locale === "ar"
                  ? "ستظهر فئات المنتجات هنا قريبًا."
                  : "Product categories will appear here soon."
              }
            />
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {categories.slice(0, 6).map((category, index) => (
                <motion.div
                  key={category.id}
                  initial={{ opacity: 0, y: 12 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  transition={{ delay: Math.min(index * 0.04, 0.2), duration: 0.4, ease: "easeOut" }}
                  viewport={{ once: true }}
                >
                  <Link href={categoryPath(category)} className="block h-full">
                    <Card className="hover-lift group h-full overflow-hidden rounded-lg">
                      <div className="relative h-44 overflow-hidden bg-surface">
                        {category.image ? (
                          <img
                            src={category.image}
                            alt={locale === "ar" ? category.nameAr || category.name : category.name}
                            className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
                          />
                        ) : (
                          <div className="grid h-full w-full place-items-center bg-accent">
                            <Package className="h-10 w-10 text-accent-foreground/60" />
                          </div>
                        )}
                        {(category._count?.items ?? 0) > 0 && (
                          <div className="absolute top-3 end-3">
                            <Badge variant="secondary" className="bg-card/90 backdrop-blur-sm shadow-xs">
                              {category._count?.items} {t.common.items}
                            </Badge>
                          </div>
                        )}
                      </div>

                      <CardContent className="p-5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <h3 className="line-clamp-1 text-base font-semibold tracking-tight transition-colors group-hover:text-primary">
                              {locale === "ar" ? category.nameAr || category.name : category.name}
                            </h3>
                            {(category.description || category.descriptionAr) && (
                              <p className="mt-1 line-clamp-1 text-sm text-muted-foreground">
                                {locale === "ar"
                                  ? category.descriptionAr || category.description
                                  : category.description}
                              </p>
                            )}
                          </div>
                          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-accent text-accent-foreground transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                            <ChevronRight className="h-4 w-4 rtl:rotate-180" />
                          </span>
                        </div>
                      </CardContent>
                    </Card>
                  </Link>
                </motion.div>
              ))}
            </div>
          )}

          {!loadingCategories && !categoriesError && categories.length > 0 && (
            <div className="pt-10 text-center">
              <Button size="lg" variant="outline" asChild>
                <Link href="/categories">
                  {t.common.viewAll}
                  <ArrowRight className="h-4 w-4 rtl:rotate-180" />
                </Link>
              </Button>
            </div>
          )}
        </div>
      </section>

      {/* ============================ CABIN CONFIGURATOR TEASER ============================ */}
      <section className="border-y border-border bg-surface py-16 md:py-20">
        <div className="container mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid items-center gap-10 lg:grid-cols-2">
            <motion.div {...fadeUp} className="space-y-6">
              <SectionHeader
                align="start"
                eyebrow={locale === "ar" ? "تصميم مخصص" : "Custom Design"}
                eyebrowVariant="electric"
                title={
                  locale === "ar"
                    ? "صمم كابينة المصعد الخاصة بك"
                    : "Design Your Elevator Cabin"
                }
                description={
                  locale === "ar"
                    ? "اختر المواد، الألوان، الإضاءة والتشطيبات لكابينة المصعد. احصل على تصور فوري وعروض أسعار من الموردين."
                    : "Choose materials, colors, lighting and finishes for your elevator cabin. Get an instant visualization and quotes from suppliers."
                }
              />

              <div className="grid gap-2.5 sm:grid-cols-2">
                {[
                  locale === "ar" ? "اختر خامات الجدران والأرضيات" : "Select wall and floor materials",
                  locale === "ar" ? "حدد نظام الإضاءة LED" : "Choose LED lighting system",
                  locale === "ar" ? "اختر تصميم الأبواب" : "Select door design",
                  locale === "ar" ? "احصل على عروض أسعار فورية" : "Get instant quotes",
                ].map((text, i) => (
                  <div
                    key={i}
                    className="flex items-center gap-2.5 rounded-lg border border-border bg-card px-3.5 py-3"
                  >
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />
                    <span className="text-sm font-medium text-foreground">{text}</span>
                  </div>
                ))}
              </div>

              <Button size="lg" asChild>
                <Link href="/design-cabin">
                  {locale === "ar" ? "ابدأ التصميم" : "Start Designing"}
                  <ArrowRight className="h-4 w-4 rtl:rotate-180" />
                </Link>
              </Button>
            </motion.div>

            {/* configurator preview — single accent */}
            <motion.div
              {...fadeUp}
              transition={{ ...fadeUp.transition, delay: 0.1 }}
              className="w-full"
            >
              <div className="mx-auto w-full max-w-lg overflow-hidden rounded-xl border border-border bg-card shadow-md lg:ms-auto lg:me-0">
                <div className="flex items-center justify-between border-b border-border bg-primary px-5 py-3">
                  <div className="flex items-center gap-3">
                    <span className="grid h-9 w-9 place-items-center rounded-lg bg-primary-foreground/15">
                      <Settings className="h-5 w-5 text-primary-foreground" />
                    </span>
                    <span className="text-sm font-semibold text-primary-foreground">
                      {locale === "ar" ? "مصمم الكابينة" : "Cabin Configurator"}
                    </span>
                  </div>
                  <Badge variant="outline" className="border-primary-foreground/30 text-primary-foreground">
                    {locale === "ar" ? "خطوة 2 من 4" : "Step 2 of 4"}
                  </Badge>
                </div>

                <div className="space-y-4 p-5">
                  {/* wall material */}
                  <div className="space-y-2">
                    <label className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      <span className="h-3 w-1 rounded-full bg-primary" />
                      {locale === "ar" ? "خامة الجدران" : "Wall Material"}
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {[
                        { tone: "bg-muted", selected: true },
                        { tone: "bg-secondary", selected: false },
                        { tone: "bg-accent", selected: false },
                      ].map((mat, idx) => (
                        <div
                          key={idx}
                          className={`relative h-12 rounded-lg ${mat.tone} ${
                            mat.selected
                              ? "ring-2 ring-primary ring-offset-2 ring-offset-card"
                              : "opacity-70"
                          }`}
                        >
                          {mat.selected && (
                            <span className="absolute -top-1 grid h-5 w-5 place-items-center rounded-full bg-primary text-primary-foreground shadow-sm end-[-0.25rem]">
                              <Check className="h-3 w-3" />
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* flooring */}
                  <div className="space-y-2">
                    <label className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      <span className="h-3 w-1 rounded-full bg-primary" />
                      {locale === "ar" ? "الأرضية" : "Flooring"}
                    </label>
                    <div className="space-y-2">
                      {[
                        { name: locale === "ar" ? "جرانيت" : "Granite", selected: false },
                        { name: "PVC", selected: true },
                      ].map((floor, idx) => (
                        <div
                          key={idx}
                          className={`flex items-center justify-between rounded-lg border px-3 py-2.5 ${
                            floor.selected
                              ? "border-primary bg-accent"
                              : "border-border bg-surface"
                          }`}
                        >
                          <span
                            className={`text-sm font-medium ${
                              floor.selected ? "text-accent-foreground" : "text-muted-foreground"
                            }`}
                          >
                            {floor.name}
                          </span>
                          <span
                            className={`grid h-5 w-5 place-items-center rounded-full border-2 ${
                              floor.selected ? "border-primary bg-primary" : "border-border-strong"
                            }`}
                          >
                            {floor.selected && <Check className="h-3 w-3 text-primary-foreground" />}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* lighting */}
                  <div className="space-y-2">
                    <label className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      <span className="h-3 w-1 rounded-full bg-primary" />
                      {locale === "ar" ? "الإضاءة" : "Lighting"}
                    </label>
                    <div className="flex gap-2">
                      {["Warm", "Cool", "RGB"].map((light, idx) => (
                        <div
                          key={idx}
                          className={`flex-1 rounded-lg px-2 py-2 text-center text-xs font-medium ${
                            idx === 1
                              ? "bg-primary text-primary-foreground"
                              : "bg-secondary text-secondary-foreground"
                          }`}
                        >
                          {localizeAttributeValue(light, locale)}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* ============================ MOST REQUESTED PRODUCTS ============================ */}
      {featuredItems.length > 0 && (
        <section className="py-16 md:py-20">
          <div className="container mx-auto px-4 sm:px-6 lg:px-8">
            <SectionHeader
              align="center"
              eyebrow={t.home.featured.badge}
              eyebrowVariant="electric"
              title={t.home.featured.title}
              description={t.home.featured.description}
              className="mx-auto mb-4 max-w-2xl"
            />
            <ProductGrid items={featuredItems.slice(0, 8)} />
            <div className="pt-10 text-center">
              <Button size="lg" variant="outline" asChild>
                <Link href="/items">
                  {t.common.viewAll}
                  <ArrowRight className="h-4 w-4 rtl:rotate-180" />
                </Link>
              </Button>
            </div>
          </div>
        </section>
      )}

      {/* ============================ HOW IT WORKS ============================ */}
      <section className="border-y border-border bg-surface py-16 md:py-20">
        <div className="container mx-auto px-4 sm:px-6 lg:px-8">
          <SectionHeader
            align="center"
            eyebrow={t.home.howItWorks.badge}
            title={t.home.howItWorks.title}
            description={t.home.howItWorks.description}
            className="mx-auto mb-12 max-w-2xl"
          />

          <div className="relative grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {/* connecting hairline (desktop) */}
            <div className="pointer-events-none absolute inset-x-12 top-7 hidden h-px bg-border lg:block" />
            {howItWorksSteps.map((step, index) => {
              const Icon = step.icon;
              return (
                <motion.div
                  key={index}
                  initial={{ opacity: 0, y: 12 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  transition={{ delay: Math.min(index * 0.06, 0.24), duration: 0.4, ease: "easeOut" }}
                  viewport={{ once: true }}
                  className="relative"
                >
                  <Card className="h-full bg-card p-6 text-start">
                    <div className="mb-4 flex items-center gap-3">
                      <span className="relative grid h-12 w-12 shrink-0 place-items-center rounded-lg bg-primary text-primary-foreground shadow-primary">
                        <Icon className="h-6 w-6" />
                      </span>
                      <span className="grid h-7 w-7 place-items-center rounded-full border border-border bg-background text-xs font-bold text-muted-foreground">
                        {index + 1}
                      </span>
                    </div>
                    <h3 className="mb-1.5 text-base font-semibold tracking-tight">
                      {step.title}
                    </h3>
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      {step.description}
                    </p>
                  </Card>
                </motion.div>
              );
            })}
          </div>

          <div className="pt-10 text-center">
            <Button size="lg" asChild>
              <Link href="/projects/new">
                {t.home.howItWorks.startBtn}
                <ArrowRight className="h-4 w-4 rtl:rotate-180" />
              </Link>
            </Button>
          </div>
        </div>
      </section>

      {/* ============================ TRUSTED SUPPLIERS ============================ */}
      {featuredTraders.length > 0 && (
        <section className="py-16 md:py-20">
          <div className="container mx-auto px-4 sm:px-6 lg:px-8">
            <SectionHeader
              align="center"
              eyebrow={t.home.suppliers.badge}
              title={t.home.suppliers.title}
              description={t.home.suppliers.description}
              className="mx-auto mb-10 max-w-2xl"
            />

            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {featuredTraders.slice(0, 6).map((trader, index) => {
                const traderDesc =
                  locale === "ar"
                    ? trader.descriptionAr || trader.description
                    : trader.description;
                return (
                  <motion.div
                    key={trader.id}
                    initial={{ opacity: 0, y: 12 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    transition={{ delay: Math.min(index * 0.04, 0.2), duration: 0.4, ease: "easeOut" }}
                    viewport={{ once: true }}
                  >
                    <Card className="hover-lift group flex h-full flex-col p-6">
                      <div className="flex items-center gap-4">
                        <span className="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-lg border border-border bg-surface">
                          {trader.logo ? (
                            <img
                              src={trader.logo}
                              alt={trader.companyName}
                              className="h-full w-full object-contain"
                            />
                          ) : (
                            <span className="text-xl font-bold text-accent-foreground">
                              {trader.companyName.charAt(0)}
                            </span>
                          )}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <h3 className="line-clamp-1 text-base font-semibold tracking-tight">
                              {trader.companyName}
                            </h3>
                            {trader.isVerified && (
                              <BadgeCheck className="h-4 w-4 shrink-0 text-electric" />
                            )}
                          </div>
                          <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
                            {Array.from(
                              new Set(
                                [
                                  localizeCity(trader.city, locale),
                                  localizeCity(trader.governorate, locale),
                                ].filter(Boolean)
                              )
                            ).join(locale === "ar" ? "، " : ", ") ||
                              t.home.suppliers.specialized}
                          </p>
                        </div>
                      </div>

                      {traderDesc && (
                        <p className="mt-4 line-clamp-2 flex-1 text-sm leading-relaxed text-muted-foreground">
                          {traderDesc}
                        </p>
                      )}

                      {/* credibility cues */}
                      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-4">
                        {trader.rating != null && trader.rating > 0 ? (
                          <Badge variant="warning">
                            <Star className="h-3 w-3 fill-current" />
                            {trader.rating.toFixed(1)}
                          </Badge>
                        ) : null}
                        {trader.totalReviews != null && trader.totalReviews > 0 ? (
                          <Badge variant="secondary">
                            {trader.totalReviews}{" "}
                            {locale === "ar" ? "تقييم" : "reviews"}
                          </Badge>
                        ) : null}
                        {trader.isVerified && (
                          <Badge variant="success">
                            <BadgeCheck className="h-3 w-3" />
                            {locale === "ar" ? "معتمد" : "Verified"}
                          </Badge>
                        )}
                      </div>
                    </Card>
                  </motion.div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* ============================ WHY MONTRA ============================ */}
      <section className="border-t border-border bg-surface py-16 md:py-20">
        <div className="container mx-auto px-4 sm:px-6 lg:px-8">
          <SectionHeader
            align="center"
            eyebrow={locale === "ar" ? "مصمّمة لمحترفي المصاعد" : "Built for elevator pros"}
            title={
              locale === "ar"
                ? "ليه شركات التركيب والصيانة بتختار مونترا؟"
                : "Why installation & maintenance companies choose Montra"
            }
            description={
              locale === "ar"
                ? "إحنا فاهمين شغلك: عميل بيستعجل، أسعار بتتغيّر كل يوم، وسمعتك على المحك. مونترا بتديك السعر فورًا، كل حاجة في مكان واحد، وضمان من الطلب للتسليم."
                : "We understand your day: a client in a hurry, prices that shift daily, and your reputation on the line. Montra gives you instant pricing, everything in one place, and a guarantee from order to delivery."
            }
            className="mx-auto mb-10 max-w-2xl"
          />

          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
            {benefits.map((benefit, index) => {
              const Icon = benefit.icon;
              return (
                <motion.div
                  key={benefit.title}
                  initial={{ opacity: 0, y: 12 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  transition={{ delay: Math.min(index * 0.04, 0.16), duration: 0.4, ease: "easeOut" }}
                  viewport={{ once: true }}
                >
                  <Card className="hover-lift h-full p-6">
                    <span className="mb-4 inline-grid h-12 w-12 place-items-center rounded-lg bg-accent text-accent-foreground">
                      <Icon className="h-6 w-6" />
                    </span>
                    <h3 className="mb-1.5 text-base font-semibold tracking-tight">
                      {benefit.title}
                    </h3>
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      {benefit.description}
                    </p>
                  </Card>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ============================ PRICE A WHOLE ELEVATOR (BOM) ============================ */}
      {/* B2B star block — the founder's core wedge: an installation company can
          spec a whole elevator and get a ready, fair quote in minutes instead of
          chasing suppliers. Mirrors the cabin-teaser two-column pattern. */}
      <section className="py-16 md:py-20">
        <div className="container mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid items-center gap-10 lg:grid-cols-2">
            {/* Copy column */}
            <motion.div {...fadeUp} className="space-y-6">
              <SectionHeader
                align="start"
                eyebrow={locale === "ar" ? "المشاريع و الـ BOM" : "Projects & BOM"}
                eyebrowVariant="electric"
                title={
                  locale === "ar"
                    ? "سعّر مصعد كامل في دقايق"
                    : "Price a whole elevator in minutes"
                }
                description={
                  locale === "ar"
                    ? "ادخّل مواصفات المصعد، وخُد قائمة المكوّنات كاملة بأسعار جاهزة — وحتى لو القطع من أكتر من مورد، بتتجمّع لك في عرض واحد. تطلّع لعميلك عرض احترافي ومصداقي بثقة."
                    : "Enter the elevator's specs and get a complete bill of materials with ready prices — even when parts span several suppliers, combined into one offer. Hand your client a professional, credible quote with confidence."
                }
              />

              <div className="grid gap-2.5 sm:grid-cols-2">
                {[
                  locale === "ar" ? "ادخل المواصفات: الحمولة، السرعة، الأدوار" : "Enter load, speed, floors",
                  locale === "ar" ? "قائمة مكوّنات (BOM) كاملة تلقائيًا" : "A full bill of materials, automatically",
                  locale === "ar" ? "أسعار جاهزة — حتى من أكثر من مورد" : "Ready prices — even across suppliers",
                  locale === "ar" ? "عرض احترافي لعميلك في دقائق" : "A pro quote for your client in minutes",
                ].map((text, i) => (
                  <div
                    key={i}
                    className="flex items-center gap-2.5 rounded-lg border border-border bg-card px-3.5 py-3"
                  >
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />
                    <span className="text-sm font-medium text-foreground">{text}</span>
                  </div>
                ))}
              </div>

              <Button size="lg" asChild>
                <Link href="/projects/new">
                  {locale === "ar" ? "ابدأ مشروع" : "Start a project"}
                  <ArrowRight className="h-4 w-4 rtl:rotate-180" />
                </Link>
              </Button>
            </motion.div>

            {/* BOM preview mock — single accent, specs masked pre-order */}
            <motion.div
              {...fadeUp}
              transition={{ ...fadeUp.transition, delay: 0.1 }}
              className="w-full"
            >
              <div className="mx-auto w-full max-w-lg overflow-hidden rounded-xl border border-border bg-card shadow-md lg:ms-auto lg:me-0">
                <div className="flex items-center justify-between border-b border-border bg-primary px-5 py-3">
                  <div className="flex items-center gap-3">
                    <span className="grid h-9 w-9 place-items-center rounded-lg bg-primary-foreground/15">
                      <FileText className="h-5 w-5 text-primary-foreground" />
                    </span>
                    <span className="text-sm font-semibold text-primary-foreground">
                      {locale === "ar" ? "قائمة مكوّنات المشروع" : "Project BOM"}
                    </span>
                  </div>
                  <Badge variant="outline" className="border-primary-foreground/30 text-primary-foreground">
                    {locale === "ar" ? "عرض جاهز" : "Quote ready"}
                  </Badge>
                </div>

                <div className="space-y-2 p-5">
                  {[
                    {
                      name: locale === "ar" ? "ماكينة جر" : "Traction machine",
                      spec: "6.3 kW",
                      qty: "×1",
                    },
                    {
                      name: locale === "ar" ? "لوحة تحكم" : "Control panel",
                      spec: "VVVF",
                      qty: "×1",
                    },
                    {
                      name: locale === "ar" ? "باب أوتوماتيك" : "Automatic door",
                      spec: locale === "ar" ? "مركز الفتح" : "Center-open",
                      qty: "×6",
                    },
                    {
                      name: locale === "ar" ? "حبال جر" : "Hoist ropes",
                      spec: "Ø8 mm",
                      qty: "×5",
                    },
                  ].map((row, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between gap-3 rounded-lg border border-border bg-surface px-3.5 py-2.5"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="h-3 w-1 shrink-0 rounded-full bg-primary" />
                        <span className="truncate text-sm font-medium text-foreground">{row.name}</span>
                        <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                          {row.spec}
                        </span>
                      </div>
                      <span className="shrink-0 text-xs font-semibold text-muted-foreground">{row.qty}</span>
                    </div>
                  ))}

                  {/* instant total — electric reserved for price */}
                  <div className="mt-1 flex items-center justify-between gap-3 rounded-lg border border-electric/30 bg-electric/5 px-3.5 py-3">
                    <span className="text-sm font-semibold text-foreground">
                      {locale === "ar" ? "الإجمالي الفوري" : "Instant total"}
                    </span>
                    <span className="text-base font-bold text-electric">
                      {locale === "ar" ? "٤٨٬٧٥٠ ج.م" : "EGP 48,750"}
                    </span>
                  </div>
                  <p className="pt-1 text-center text-[11px] text-muted-foreground">
                    {locale === "ar" ? "مثال توضيحي" : "Illustrative example"}
                  </p>
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* ============================ FINAL CTA ============================ */}
      <section className="border-t border-border">
        <div className="container mx-auto px-4 py-16 sm:px-6 md:py-20 lg:px-8">
          <div className="relative overflow-hidden rounded-xl border border-border bg-ink px-6 py-12 text-center text-ink-foreground md:px-12 md:py-16">
            <div className="pointer-events-none absolute inset-0 blueprint-grid opacity-50" />
            <div className="pointer-events-none absolute -top-20 mx-auto h-64 w-64 rounded-full bg-electric/20 blur-3xl start-0 end-0" />
            <div className="relative z-10 mx-auto max-w-2xl">
              <h2 className="text-2xl font-semibold tracking-tight md:text-3xl">
                {t.home.cta.title}
              </h2>
              <p className="mx-auto mt-3 max-w-xl leading-relaxed text-ink-foreground/75">
                {t.home.cta.description}
              </p>
              <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
                <Button size="xl" variant="electric" asChild>
                  <Link href="/projects/new">
                    <FileText className="h-5 w-5" />
                    {t.home.cta.uploadBtn}
                  </Link>
                </Button>
                <Button
                  size="xl"
                  variant="outline"
                  asChild
                  className="border-ink-foreground/25 bg-ink-foreground/5 text-ink-foreground hover:border-ink-foreground/40 hover:bg-ink-foreground/10"
                >
                  <Link href="/items">
                    <Package className="h-5 w-5" />
                    {t.home.hero.browseItemsBtn}
                  </Link>
                </Button>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
