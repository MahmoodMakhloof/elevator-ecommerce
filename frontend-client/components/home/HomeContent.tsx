"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ProductGrid } from "@/components/product/ProductGrid";
import { apiClient } from "@/lib/api/client";
import { useI18n } from "@/lib/i18n";
import {
  ArrowRight,
  Star,
  TrendingUp,
  Users,
  Package,
  FileText,
  Zap,
  Shield,
  Clock,
  CheckCircle2,
  ChevronRight,
  Settings,
  Check,
} from "lucide-react";
import type { Item, TraderProfile, Category } from "@/lib/types";

interface HomeContentProps {
  banners: Array<{
    id: string;
    title: string;
    description?: string;
    image: string;
    link?: string;
  }>;
  featuredItems: Item[];
  regularItems: Item[];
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
  regularItems,
  featuredTraders,
}: HomeContentProps) {
  const { t, locale } = useI18n();
  const [categories, setCategories] = useState<Category[]>([]);
  const [loadingCategories, setLoadingCategories] = useState(true);
  const [categoriesError, setCategoriesError] = useState(false);

  const stats = [
    { value: "250+", label: t.home.stats.suppliers, icon: Users },
    { value: "12k+", label: t.home.stats.parts, icon: Package },
    { value: "24h", label: t.home.stats.turnaround, icon: Clock },
  ];

  const heroSteps = [
    { icon: FileText, title: t.home.howItWorks.step1.title },
    { icon: Zap, title: t.home.howItWorks.step2.title },
    { icon: Users, title: t.home.howItWorks.step3.title },
  ];

  const benefits = [
    {
      icon: Zap,
      title: t.home.benefits.saveTime.title,
      description: t.home.benefits.saveTime.description,
    },
    {
      icon: Shield,
      title: t.home.benefits.verified.title,
      description: t.home.benefits.verified.description,
    },
    {
      icon: TrendingUp,
      title: t.home.benefits.bestPrices.title,
      description: t.home.benefits.bestPrices.description,
    },
    {
      icon: FileText,
      title: t.home.benefits.documentation.title,
      description: t.home.benefits.documentation.description,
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

  return (
    <div className="bg-background">
      {/* ============================ HERO ============================ */}
      <section className="relative overflow-hidden border-b border-border bg-primary text-primary-foreground">
        <div className="absolute inset-0 bg-engineered-grid-light opacity-60" />
        {/* subtle luminosity */}
        <div className="pointer-events-none absolute -top-24 h-72 w-72 rounded-full bg-white/15 blur-3xl start-[-3rem]" />
        <div className="pointer-events-none absolute bottom-[-6rem] h-72 w-72 rounded-full bg-white/10 blur-3xl end-[-3rem]" />

        <div className="container relative z-10 mx-auto px-4 py-20 sm:px-6 md:py-28 lg:px-8">
          <div className="mx-auto max-w-3xl text-center">
            <motion.div {...fadeUp}>
              <Badge
                variant="outline"
                className="mb-5 border-white/20 bg-white/10 text-white backdrop-blur-sm"
              >
                <Zap className="h-3 w-3" />
                {t.home.hero.badge}
              </Badge>
            </motion.div>

            <motion.h1
              {...fadeUp}
              transition={{ ...fadeUp.transition, delay: 0.05 }}
              className="text-balance text-3xl font-bold leading-[1.12] tracking-tight md:text-5xl lg:text-[3.25rem]"
            >
              {t.home.hero.title}
            </motion.h1>

            <motion.p
              {...fadeUp}
              transition={{ ...fadeUp.transition, delay: 0.1 }}
              className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-primary-foreground/80 md:text-lg"
            >
              {t.home.hero.description}
            </motion.p>

            <motion.div
              {...fadeUp}
              transition={{ ...fadeUp.transition, delay: 0.15 }}
              className="mt-8 flex flex-col justify-center gap-3 sm:flex-row"
            >
              <Button
                size="xl"
                asChild
                className="bg-white text-primary shadow-lg hover:bg-white/90"
              >
                <Link href="/projects/new">
                  <FileText className="h-5 w-5" />
                  {t.home.hero.createProjectBtn}
                </Link>
              </Button>
              <Button
                size="xl"
                variant="outline"
                asChild
                className="border-white/25 bg-white/5 text-white hover:bg-white/10 hover:text-white"
              >
                <Link href="/items">
                  <Package className="h-5 w-5" />
                  {t.home.hero.browseItemsBtn}
                </Link>
              </Button>
            </motion.div>

            {/* slim process strip */}
            <motion.div
              {...fadeUp}
              transition={{ ...fadeUp.transition, delay: 0.2 }}
              className="mx-auto mt-12 flex max-w-2xl flex-col items-stretch gap-2 sm:flex-row sm:items-center"
            >
              {heroSteps.map((step, i) => (
                <div key={i} className="flex flex-1 items-center gap-2">
                  <div className="flex flex-1 items-center gap-3 rounded-lg border border-white/10 bg-white/5 px-4 py-3 text-start backdrop-blur-sm">
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-white text-xs font-bold text-primary">
                      {i + 1}
                    </span>
                    <span className="text-sm font-medium leading-tight text-primary-foreground/90">
                      {step.title}
                    </span>
                  </div>
                  {i < heroSteps.length - 1 && (
                    <ChevronRight className="hidden h-4 w-4 shrink-0 text-white/30 sm:block rtl:rotate-180" />
                  )}
                </div>
              ))}
            </motion.div>
          </div>
        </div>
      </section>

      {/* ============================ TRUST / STATS STRIP ============================ */}
      <section className="border-b border-border bg-surface">
        <div className="container mx-auto grid grid-cols-3 divide-x divide-border px-4 sm:px-6 lg:px-8 rtl:divide-x-reverse">
          {stats.map((stat) => {
            const Icon = stat.icon;
            return (
              <div
                key={stat.label}
                className="flex items-center justify-center gap-3 py-6 md:gap-4"
              >
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-accent text-accent-foreground">
                  <Icon className="h-5 w-5" />
                </span>
                <div className="text-start">
                  <div className="text-xl font-bold tracking-tight text-foreground md:text-2xl">
                    {stat.value}
                  </div>
                  <div className="text-xs text-muted-foreground md:text-sm">
                    {stat.label}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* ============================ CATEGORIES ============================ */}
      <section className="py-16 md:py-20">
        <div className="container mx-auto px-4 sm:px-6 lg:px-8">
          <div className="mx-auto mb-10 max-w-2xl text-center">
            <Badge variant="outline" className="mb-3">
              {t.home.categories.badge}
            </Badge>
            <h2 className="text-2xl font-semibold tracking-tight md:text-3xl">
              {t.home.categories.title}
            </h2>
            <p className="mt-2 leading-relaxed text-muted-foreground">
              {t.home.categories.description}
            </p>
          </div>

          {loadingCategories ? (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <Card key={i} className="overflow-hidden">
                  <div className="skeleton h-44 w-full" />
                  <CardContent className="p-5">
                    <div className="skeleton mb-2 h-5 w-3/4 rounded" />
                    <div className="skeleton h-4 w-1/2 rounded" />
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : categoriesError ? (
            <div className="mx-auto max-w-md rounded-xl border border-border bg-destructive-soft p-8 text-center">
              <p className="font-medium text-destructive">
                {locale === "ar"
                  ? "تعذر تحميل الفئات"
                  : "Couldn't load categories"}
              </p>
              <Button
                variant="outline"
                size="sm"
                className="mt-4"
                onClick={loadCategories}
              >
                {locale === "ar" ? "إعادة المحاولة" : "Retry"}
              </Button>
            </div>
          ) : categories.length === 0 ? (
            <div className="mx-auto max-w-md rounded-xl border border-border bg-card p-10 text-center text-muted-foreground shadow-sm">
              {locale === "ar" ? "لا توجد فئات بعد" : "No categories yet"}
            </div>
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
                  <Link href={`/items?category=${category.id}`} className="block h-full">
                    <Card className="hover-lift group h-full overflow-hidden">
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
                        <div className="absolute top-3 end-3">
                          <Badge variant="secondary" className="bg-card/90 backdrop-blur-sm shadow-xs">
                            {category._count?.items || 0} {t.common.items}
                          </Badge>
                        </div>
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
                          <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground transition-colors group-hover:text-primary rtl:rotate-180" />
                        </div>
                      </CardContent>
                    </Card>
                  </Link>
                </motion.div>
              ))}
            </div>
          )}

          {!loadingCategories && !categoriesError && categories.length > 6 && (
            <div className="pt-8 text-center">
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
              <Badge variant="outline">
                {locale === "ar" ? "تصميم مخصص" : "Custom Design"}
              </Badge>
              <h2 className="text-2xl font-semibold tracking-tight lg:text-3xl">
                {locale === "ar"
                  ? "صمم كابينة المصعد الخاصة بك"
                  : "Design Your Elevator Cabin"}
              </h2>
              <p className="leading-relaxed text-muted-foreground">
                {locale === "ar"
                  ? "اختر المواد، الألوان، الإضاءة والتشطيبات لكابينة المصعد. احصل على تصور فوري وعروض أسعار من الموردين."
                  : "Choose materials, colors, lighting and finishes for your elevator cabin. Get an instant visualization and quotes from suppliers."}
              </p>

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
                <Link href="/projects/new">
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
                    <span className="grid h-9 w-9 place-items-center rounded-lg bg-white/15">
                      <Settings className="h-5 w-5 text-primary-foreground" />
                    </span>
                    <span className="text-sm font-semibold text-primary-foreground">
                      {locale === "ar" ? "مصمم الكابينة" : "Cabin Configurator"}
                    </span>
                  </div>
                  <Badge variant="outline" className="border-white/30 text-primary-foreground">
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
                          {light}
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
            <div className="mx-auto mb-8 max-w-2xl text-center">
              <Badge variant="outline" className="mb-3">
                {t.home.featured.badge}
              </Badge>
              <h2 className="text-2xl font-semibold tracking-tight md:text-3xl">
                {t.home.featured.title}
              </h2>
              <p className="mt-2 leading-relaxed text-muted-foreground">
                {t.home.featured.description}
              </p>
            </div>
            <ProductGrid items={featuredItems.slice(0, 8)} />
            <div className="pt-8 text-center">
              <Button size="lg" variant="outline" asChild>
                <Link href="/items?featured=true">
                  {t.common.viewAll}
                  <ArrowRight className="h-4 w-4 rtl:rotate-180" />
                </Link>
              </Button>
            </div>
          </div>
        </section>
      )}

      {/* ============================ TRUSTED SUPPLIERS ============================ */}
      {featuredTraders.length > 0 && (
        <section className="border-y border-border bg-surface py-16 md:py-20">
          <div className="container mx-auto px-4 sm:px-6 lg:px-8">
            <div className="mx-auto mb-10 max-w-2xl text-center">
              <Badge variant="outline" className="mb-3">
                {t.home.suppliers.badge}
              </Badge>
              <h2 className="text-2xl font-semibold tracking-tight md:text-3xl">
                {t.home.suppliers.title}
              </h2>
              <p className="mt-2 leading-relaxed text-muted-foreground">
                {t.home.suppliers.description}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-3 lg:grid-cols-6">
              {featuredTraders.slice(0, 6).map((trader, index) => (
                <motion.div
                  key={trader.id}
                  initial={{ opacity: 0 }}
                  whileInView={{ opacity: 1 }}
                  transition={{ delay: Math.min(index * 0.04, 0.2), duration: 0.4 }}
                  viewport={{ once: true }}
                  className="group relative flex h-32 items-center justify-center bg-card p-6"
                >
                  {trader.logo ? (
                    <img
                      src={trader.logo}
                      alt={trader.companyName}
                      className="max-h-full max-w-full object-contain opacity-65 grayscale transition-all duration-300 group-hover:opacity-100 group-hover:grayscale-0"
                    />
                  ) : (
                    <div className="grid h-16 w-16 place-items-center rounded-lg bg-accent transition-colors">
                      <span className="text-2xl font-bold text-accent-foreground">
                        {trader.companyName.charAt(0)}
                      </span>
                    </div>
                  )}

                  {trader.rating != null && trader.rating > 0 && (
                    <div className="absolute top-2 opacity-0 transition-opacity duration-300 group-hover:opacity-100 end-2">
                      <Badge variant="warning" className="shadow-xs">
                        <Star className="h-3 w-3 fill-current" />
                        {trader.rating.toFixed(1)}
                      </Badge>
                    </div>
                  )}
                </motion.div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ============================ WHY MONTRA ============================ */}
      <section className="py-16 md:py-20">
        <div className="container mx-auto px-4 sm:px-6 lg:px-8">
          <div className="mx-auto mb-10 max-w-2xl text-center">
            <Badge variant="outline" className="mb-3">
              {t.home.benefits.badge}
            </Badge>
            <h2 className="text-2xl font-semibold tracking-tight md:text-3xl">
              {t.home.benefits.title}
            </h2>
            <p className="mt-2 leading-relaxed text-muted-foreground">
              {t.home.benefits.description}
            </p>
          </div>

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
                  <Card className="h-full p-6">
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

      {/* ============================ FINAL CTA ============================ */}
      <section className="border-t border-border">
        <div className="container mx-auto px-4 py-16 sm:px-6 md:py-20 lg:px-8">
          <div className="relative overflow-hidden rounded-xl border border-primary bg-primary px-6 py-12 text-center text-primary-foreground md:px-12 md:py-16">
            <div className="absolute inset-0 bg-engineered-grid-light opacity-50" />
            <div className="pointer-events-none absolute -top-16 left-1/2 h-56 w-56 -translate-x-1/2 rounded-full bg-white/10 blur-3xl" />
            <div className="relative z-10 mx-auto max-w-2xl">
              <h2 className="text-2xl font-semibold tracking-tight md:text-3xl">
                {t.home.cta.title}
              </h2>
              <p className="mx-auto mt-3 max-w-xl leading-relaxed text-primary-foreground/80">
                {t.home.cta.description}
              </p>
              <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
                <Button
                  size="xl"
                  asChild
                  className="bg-white text-primary shadow-lg hover:bg-white/90"
                >
                  <Link href="/projects/new">
                    <FileText className="h-5 w-5" />
                    {t.home.cta.uploadBtn}
                  </Link>
                </Button>
                <Button
                  size="xl"
                  variant="outline"
                  asChild
                  className="border-white/25 bg-white/5 text-white hover:bg-white/10 hover:text-white"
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
