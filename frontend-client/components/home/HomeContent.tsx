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
  CheckCircle2,
  Zap,
  Shield,
  Clock,
  Target,
  Upload,
  Search,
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
  featuredTraders: TraderProfile[];
}

export function HomeContent({
  featuredItems,
  featuredTraders,
}: HomeContentProps) {
  const { t } = useI18n();
  const [categories, setCategories] = useState<Category[]>([]);
  const [loadingCategories, setLoadingCategories] = useState(true);

  const stats = [
    { value: "250+", label: t.home.stats.suppliers, icon: Users },
    { value: "12k+", label: t.home.stats.parts, icon: Package },
    { value: "24h", label: t.home.stats.turnaround, icon: Clock },
  ];

  const howItWorksSteps = [
    {
      step: "1",
      title: t.home.howItWorks.step1.title,
      description: t.home.howItWorks.step1.description,
      icon: Upload,
      color: "from-blue-500 to-blue-600",
    },
    {
      step: "2",
      title: t.home.howItWorks.step2.title,
      description: t.home.howItWorks.step2.description,
      icon: Search,
      color: "from-purple-500 to-purple-600",
    },
    {
      step: "3",
      title: t.home.howItWorks.step3.title,
      description: t.home.howItWorks.step3.description,
      icon: Target,
      color: "from-green-500 to-green-600",
    },
    {
      step: "4",
      title: t.home.howItWorks.step4.title,
      description: t.home.howItWorks.step4.description,
      icon: CheckCircle2,
      color: "from-orange-500 to-orange-600",
    },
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

  useEffect(() => {
    async function fetchCategories() {
      try {
        const data = await apiClient.getCategories();
        setCategories(data);
      } catch (error) {
        console.error("Failed to fetch categories:", error);
      } finally {
        setLoadingCategories(false);
      }
    }
    fetchCategories();
  }, []);

  return (
    <div className="space-y-16">
      {/* Hero Section - BOM Focus */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-primary/10 via-primary/5 to-background border border-primary/20">
        <div className="absolute inset-0 bg-grid-white/5 [mask-image:radial-gradient(white,transparent_85%)]" />
        <div className="relative px-8 py-12 md:px-12 md:py-16 lg:px-16 lg:py-20">
          <div className="mx-auto max-w-4xl text-center">
            <Badge className="mb-4 bg-primary/20 text-primary border-primary/30">
              {t.home.hero.badge}
            </Badge>
            <h1 className="text-4xl font-bold tracking-tight sm:text-5xl md:text-6xl">
              {t.home.hero.title}
              <span className="block text-primary mt-2">{t.home.hero.titleHighlight}</span>
            </h1>
            <p className="mt-6 text-lg text-muted-foreground max-w-2xl mx-auto">
              {t.home.hero.description}
            </p>
            <div className="mt-8 flex flex-col sm:flex-row gap-4 justify-center">
              <Button size="lg" className="text-base h-12 px-8" asChild>
                <Link href="/projects/new">
                  <FileText className="h-5 w-5 ltr:mr-2 rtl:ml-2" />
                  {t.home.hero.uploadBomBtn}
                </Link>
              </Button>
              <Button size="lg" variant="outline" className="text-base h-12 px-8" asChild>
                <Link href="/items">
                  {t.home.hero.browseCatalogBtn}
                  <ArrowRight className="h-5 w-5 ltr:ml-2 rtl:mr-2" />
                </Link>
              </Button>
            </div>
            
            {/* Stats */}
            <div className="mt-12 grid grid-cols-3 gap-6 max-w-2xl mx-auto">
              {stats.map((stat) => {
                const Icon = stat.icon;
                return (
                  <div key={stat.label} className="text-center">
                    <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-primary/10 mb-2">
                      <Icon className="h-6 w-6 text-primary" />
                    </div>
                    <p className="text-2xl font-bold">{stat.value}</p>
                    <p className="text-xs text-muted-foreground">{stat.label}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section className="space-y-8">
        <div className="text-center max-w-3xl mx-auto">
          <Badge variant="outline" className="mb-4">
            {t.home.howItWorks.badge}
          </Badge>
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
            {t.home.howItWorks.title}
          </h2>
          <p className="mt-4 text-lg text-muted-foreground">
            {t.home.howItWorks.description}
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
          {howItWorksSteps.map((step, index) => {
            const Icon = step.icon;
            return (
              <motion.div
                key={step.step}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.1 }}
                viewport={{ once: true }}
              >
                <Card className="relative h-full border-2 hover:border-primary/50 transition-all duration-300 hover:shadow-lg">
                  <CardContent className="p-6">
                    <div className={`inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-br ${step.color} text-white mb-4 shadow-lg`}>
                      <Icon className="h-7 w-7" />
                    </div>
                    <div className="absolute top-4 ltr:right-4 rtl:left-4 w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center">
                      <span className="text-sm font-bold text-primary">{step.step}</span>
                    </div>
                    <h3 className="text-lg font-semibold mb-2">{step.title}</h3>
                    <p className="text-sm text-muted-foreground leading-relaxed">
                      {step.description}
                    </p>
                  </CardContent>
                </Card>
              </motion.div>
            );
          })}
        </div>

        <div className="text-center pt-4">
          <Button size="lg" asChild>
            <Link href="/projects/new">
              {t.home.howItWorks.startBtn}
              <ArrowRight className="h-5 w-5 ltr:ml-2 rtl:mr-2" />
            </Link>
          </Button>
        </div>
      </section>

      {/* Why Choose Us */}
      <section className="space-y-8">
        <div className="text-center max-w-3xl mx-auto">
          <Badge variant="outline" className="mb-4">
            {t.home.benefits.badge}
          </Badge>
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
            {t.home.benefits.title}
          </h2>
          <p className="mt-4 text-lg text-muted-foreground">
            {t.home.benefits.description}
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
          {benefits.map((benefit, index) => {
            const Icon = benefit.icon;
            return (
              <motion.div
                key={benefit.title}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.1 }}
                viewport={{ once: true }}
              >
                <Card className="h-full hover:shadow-md transition-all duration-300">
                  <CardContent className="p-6">
                    <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-primary/10 mb-4">
                      <Icon className="h-6 w-6 text-primary" />
                    </div>
                    <h3 className="text-lg font-semibold mb-2">{benefit.title}</h3>
                    <p className="text-sm text-muted-foreground leading-relaxed">
                      {benefit.description}
                    </p>
                  </CardContent>
                </Card>
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* Categories Section */}
      <section className="space-y-8">
        <div className="flex items-center justify-between">
          <div>
            <Badge variant="outline" className="mb-4">
              {t.home.categories.badge}
            </Badge>
            <h2 className="text-3xl font-bold tracking-tight">{t.home.categories.title}</h2>
            <p className="mt-2 text-muted-foreground">
              {t.home.categories.description}
            </p>
          </div>
          <Button variant="ghost" asChild className="hidden sm:flex">
            <Link href="/categories">
              {t.common.viewAll}
              <ArrowRight className="h-4 w-4 ltr:ml-2 rtl:mr-2" />
            </Link>
          </Button>
        </div>
        {loadingCategories ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <Card key={i} className="border-border/70">
                <CardContent className="p-6">
                  <div className="flex items-center gap-4">
                    <div className="h-16 w-16 bg-muted animate-pulse rounded-lg" />
                    <div className="flex-1 space-y-2">
                      <div className="h-4 bg-muted animate-pulse rounded w-3/4" />
                      <div className="h-3 bg-muted animate-pulse rounded w-1/2" />
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {categories.slice(0, 6).map((category) => (
              <Link key={category.id} href={`/items?category=${category.id}`}>
                <Card className="hover:shadow-lg transition-all duration-300 hover:-translate-y-1 border-border/70 overflow-hidden group h-full">
                  <CardContent className="p-6">
                    <div className="flex items-center gap-4">
                      <div className="h-16 w-16 rounded-xl overflow-hidden bg-muted flex-shrink-0 ring-2 ring-primary/10 group-hover:ring-primary/30 transition-all">
                        {category.image ? (
                          <img
                            src={category.image}
                            alt={category.name}
                            className="h-full w-full object-cover group-hover:scale-110 transition-transform duration-300"
                          />
                        ) : (
                          <div className="h-full w-full bg-gradient-to-br from-primary/20 to-primary/10 flex items-center justify-center text-2xl">
                            📦
                          </div>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <h3 className="font-semibold truncate group-hover:text-primary transition-colors">
                          {category.name}
                        </h3>
                        <p className="text-sm text-muted-foreground">
                          {category._count?.items || 0} {t.common.items}
                        </p>
                      </div>
                      <ArrowRight className="h-5 w-5 text-muted-foreground group-hover:translate-x-1 group-hover:text-primary transition-all ltr:group-hover:translate-x-1 rtl:group-hover:-translate-x-1" />
                    </div>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Featured Items */}
      <section className="space-y-8">
        <div className="flex items-center justify-between">
          <div>
            <Badge variant="outline" className="mb-4">
              <TrendingUp className="h-3 w-3 ltr:mr-1 rtl:ml-1" />
              {t.home.featured.badge}
            </Badge>
            <h2 className="text-3xl font-bold tracking-tight">{t.home.featured.title}</h2>
            <p className="mt-2 text-muted-foreground">
              {t.home.featured.description}
            </p>
          </div>
          <Button variant="ghost" asChild className="hidden sm:flex">
            <Link href="/items">
              {t.common.viewAll}
              <ArrowRight className="h-4 w-4 ltr:ml-2 rtl:mr-2" />
            </Link>
          </Button>
        </div>
        <ProductGrid items={featuredItems} />
      </section>

      {/* Trusted Suppliers */}
      <section className="space-y-8">
        <div className="flex items-center justify-between">
          <div>
            <Badge variant="outline" className="mb-4">
              <Shield className="h-3 w-3 ltr:mr-1 rtl:ml-1" />
              {t.home.suppliers.badge}
            </Badge>
            <h2 className="text-3xl font-bold tracking-tight">{t.home.suppliers.title}</h2>
            <p className="mt-2 text-muted-foreground">
              {t.home.suppliers.description}
            </p>
          </div>
          <Button variant="ghost" asChild className="hidden sm:flex">
            <Link href="/traders">
              {t.common.viewAll}
              <ArrowRight className="h-4 w-4 ltr:ml-2 rtl:mr-2" />
            </Link>
          </Button>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {featuredTraders.slice(0, 4).map((trader) => (
            <Card
              key={trader.id}
              className="hover:shadow-lg transition-all duration-300 hover:-translate-y-1 border-border/70 group"
            >
              <CardContent className="p-6">
                <div className="flex flex-col items-center text-center gap-4">
                  <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-primary/20 to-primary/10 flex items-center justify-center ring-2 ring-primary/20 group-hover:ring-primary/40 transition-all">
                    <span className="text-2xl font-bold text-primary">
                      {trader.companyName.charAt(0)}
                    </span>
                  </div>
                  <div className="flex-1 w-full">
                    <h3 className="font-semibold text-sm group-hover:text-primary transition-colors">
                      {trader.companyName}
                    </h3>
                    <p className="text-xs text-muted-foreground line-clamp-2 mt-1">
                      {trader.description || t.home.suppliers.specialized}
                    </p>
                    <div className="flex items-center justify-center gap-1 mt-2">
                      <Star className="h-3 w-3 fill-yellow-400 text-yellow-400" />
                      <span className="text-xs font-medium">4.8</span>
                      <span className="text-xs text-muted-foreground">(120+)</span>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      {/* Final CTA */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-primary via-primary/90 to-primary/80 p-12 text-center text-primary-foreground">
        <div className="absolute inset-0 bg-grid-white/10 [mask-image:radial-gradient(white,transparent_85%)]" />
        <div className="relative max-w-3xl mx-auto">
          <h2 className="text-3xl font-bold sm:text-4xl mb-4">
            {t.home.cta.title}
          </h2>
          <p className="text-lg opacity-90 mb-8">
            {t.home.cta.description}
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Button size="lg" variant="secondary" className="text-base h-12 px-8" asChild>
              <Link href="/projects/new">
                <FileText className="h-5 w-5 ltr:mr-2 rtl:ml-2" />
                {t.home.cta.uploadBtn}
              </Link>
            </Button>
            <Button size="lg" variant="outline" className="text-base h-12 px-8 bg-white/10 hover:bg-white/20 border-white/30 text-white" asChild>
              <Link href="/register">
                {t.home.cta.createAccountBtn}
                <ArrowRight className="h-5 w-5 ltr:ml-2 rtl:mr-2" />
              </Link>
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}
