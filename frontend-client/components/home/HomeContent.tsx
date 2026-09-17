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
import { SectionHeader } from "@/components/ui/section-header";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { ProductGrid } from "@/components/product/ProductGrid";
import { HeroBannerSlider } from "@/components/home/HeroBannerSlider";
import { apiClient } from "@/lib/api/client";
import { useI18n } from "@/lib/i18n";
import { ArrowRight, Package, FileText, ChevronRight, Search, Layers, Boxes } from "lucide-react";
import type { Item, Category } from "@/lib/types";

interface HomeContentProps {
  banners: Array<{
    id: string;
    title: string;
    description?: string;
    image: string;
    link?: string;
  }>;
  featuredItems: Item[];
}

export function HomeContent({
  banners,
  featuredItems,
}: HomeContentProps) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const [categories, setCategories] = useState<Category[]>([]);
  const [loadingCategories, setLoadingCategories] = useState(true);
  const [categoriesError, setCategoriesError] = useState(false);
  const [search, setSearch] = useState("");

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
      {banners.length > 0 ? <HeroBannerSlider banners={banners} /> : (
        <section className="border-b border-border bg-surface">
          <div className="container mx-auto px-4 py-12 sm:px-6 md:py-16 lg:px-8">
            <p className="mb-3 text-sm font-semibold text-primary">{locale === "ar" ? "مونترا · مستلزمات المصاعد" : "Montra · Elevator essentials"}</p>
            <h1 className="max-w-3xl text-3xl font-bold leading-snug tracking-tight md:text-5xl md:leading-tight">
              {locale === "ar" ? "كل اللي محتاجه لمصعدك، في مكان واحد." : "Everything your elevator needs, in one place."}
            </h1>
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-muted-foreground md:text-lg">
              {locale === "ar" ? "ابحث عن قطع الغيار، قارن الخيارات، واطلب المناسب لشغلك." : "Find parts, compare your options, and order what your job needs."}
            </p>
            <form onSubmit={handleSearch} role="search" className="mt-7 flex max-w-2xl gap-2">
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute start-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
                <Input type="search" name="home-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t.items.searchPlaceholder} aria-label={t.items.searchPlaceholder} className="h-12 bg-background ps-11" />
              </div>
              <Button type="submit" className="h-12 px-5">{t.common.search}</Button>
            </form>
            <Link href="/items" className="mt-4 inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline">
              {t.home.hero.browseItemsBtn}<ArrowRight className="h-4 w-4 rtl:rotate-180" />
            </Link>
          </div>
        </section>
      )}

      {/* ============================ CATEGORIES ============================ */}
      <section className="py-10 md:py-14">
        <div className="container mx-auto px-4 sm:px-6 lg:px-8">
          <SectionHeader
            align="start"
            title={t.home.categories.title}
            className="mb-6"
          />

          {loadingCategories ? (
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <Card key={i} className="overflow-hidden">
                  <Skeleton className="h-28 sm:h-36 w-full rounded-none" />
                  <CardContent className="p-4">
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
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
              {categories.slice(0, 6).map((category, index) => (
                <motion.div
                  key={category.id}
                  initial={{ opacity: 0, y: 12 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  transition={{ delay: Math.min(index * 0.04, 0.2), duration: 0.4, ease: "easeOut" }}
                  viewport={{ once: true }}
                >
                  <Link href={`/items?category=${category.id}`} className="block h-full">
                    <Card className="hover-lift group h-full overflow-hidden rounded-lg">
                      <div className="relative h-28 sm:h-36 overflow-hidden bg-surface">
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

                      <CardContent className="p-4">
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
            <div className="pt-6 text-center">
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

      {/* ============================ MOST REQUESTED PRODUCTS ============================ */}
      {featuredItems.length > 0 && (
        <section className="py-10 md:py-14">
          <div className="container mx-auto px-4 sm:px-6 lg:px-8">
            <SectionHeader
              align="start"
              eyebrowVariant="electric"
              title={t.home.featured.title}
              description={t.home.featured.description}
              className="mx-auto mb-4 max-w-2xl"
            />
            <ProductGrid items={featuredItems.slice(0, 8)} />
            <div className="pt-6 text-center">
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

      <section className="border-y border-border bg-surface py-10 md:py-14">
        <div className="container mx-auto px-4 sm:px-6 lg:px-8">
          <SectionHeader title={locale === "ar" ? "شغلك أكبر من قطعة غيار؟" : "More than a spare part?"} className="mb-6" />
          <div className="grid gap-4 md:grid-cols-2">
            {[
              { href: "/projects/new", icon: FileText, title: locale === "ar" ? "جهّز مشروع مصعد كامل" : "Plan a complete elevator project", description: locale === "ar" ? "حدد المواصفات وقائمة المكونات، واطلب عرض سعر لمشروعك." : "Set your specifications and parts list, then request a project quote.", action: locale === "ar" ? "ابدأ مشروعك" : "Start your project" },
              { href: "/design-cabin", icon: Boxes, title: locale === "ar" ? "صمّم كابينتك" : "Design your cabin", description: locale === "ar" ? "اختار الخامات والتشطيبات وشوف التصميم قبل ما تطلب." : "Choose materials and finishes, and preview your cabin before ordering.", action: locale === "ar" ? "ابدأ التصميم" : "Start designing" },
            ].map(({ href, icon: Icon, title, description, action }) => (
              <Link key={href} href={href} className="group rounded-xl border border-border bg-card p-6 transition-colors hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <Icon className="mb-4 h-6 w-6 text-primary" />
                <h3 className="text-lg font-semibold">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{description}</p>
                <span className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-primary">{action}<ArrowRight className="h-4 w-4 rtl:rotate-180" /></span>
              </Link>
            ))}
          </div>
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
            <p>{locale === "ar" ? "محتاج مساعدة في الاختيار؟" : "Need help choosing?"}</p>
            <Link href="/support" className="font-medium text-primary hover:underline">{t.nav.support}</Link>
          </div>
        </div>
      </section>
    </div>
  );
}
