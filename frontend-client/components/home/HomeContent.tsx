"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ProductGrid } from "@/components/product/ProductGrid";
import { BannersCarousel } from "@/components/home/BannersCarousel";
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
  Upload,
  Search,
  Target,
  CheckCircle2,
  Sparkles,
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

export function HomeContent({
  banners,
  featuredItems,
  regularItems,
  featuredTraders,
}: HomeContentProps) {
  const { t, locale } = useI18n();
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
    <div>
      {/* Hero Section - Shorter & Compact */}
      <section className="relative overflow-hidden bg-gradient-to-br from-blue-600 via-blue-500 to-indigo-600 dark:from-blue-700 dark:via-blue-600 dark:to-indigo-700 w-full py-16 md:py-20 lg:py-24">
        {/* Animated Background Pattern */}
        <div className="absolute inset-0 opacity-10">
          <div className="absolute inset-0 bg-[linear-gradient(to_right,#ffffff1a_1px,transparent_1px),linear-gradient(to_bottom,#ffffff1a_1px,transparent_1px)] bg-[size:4rem_4rem]" />
        </div>
        
        {/* Gradient Orbs */}
        <div className="absolute top-0 ltr:left-0 rtl:right-0 w-64 h-64 bg-purple-500/30 rounded-full blur-3xl" />
        <div className="absolute bottom-0 ltr:right-0 rtl:left-0 w-64 h-64 bg-cyan-500/30 rounded-full blur-3xl" />
        
        <div className="relative z-10 w-full px-6 md:px-12">
          <div className="max-w-6xl mx-auto">
            {/* Header */}
            <motion.div
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6 }}
              className="text-center space-y-4 mb-12"
            >
              <Badge className="bg-white/20 text-white border-0 backdrop-blur-sm text-sm px-4 py-1.5 shadow-lg">
                <Zap className="w-4 h-4 ltr:mr-2 rtl:ml-2" />
                {t.home.hero.badge}
              </Badge>
              
              <h1 className="text-3xl md:text-4xl lg:text-5xl font-bold text-white leading-tight max-w-4xl mx-auto">
                {t.home.hero.title}
              </h1>
              
              <p className="text-white/90 text-base md:text-lg max-w-2xl mx-auto leading-relaxed">
                {t.home.hero.description}
              </p>
            </motion.div>

            {/* Process Flow - Compact Cards */}
            <div className="grid md:grid-cols-3 gap-6 max-w-5xl mx-auto mb-10">
              {[
                {
                  icon: FileText,
                  title: t.home.howItWorks.step1.title,
                  sub: t.home.howItWorks.step1.description,
                  color: 'from-blue-500 to-blue-600',
                  step: '1'
                },
                {
                  icon: Sparkles,
                  title: t.home.howItWorks.step2.title,
                  sub: t.home.howItWorks.step2.description,
                  highlight: true,
                  color: 'from-white to-gray-50',
                  step: '2'
                },
                {
                  icon: Users,
                  title: t.home.howItWorks.step3.title,
                  sub: t.home.howItWorks.step3.description,
                  color: 'from-green-500 to-emerald-600',
                  step: '3'
                }
              ].map((item, i) => (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.2 + i * 0.1, duration: 0.5 }}
                  className="relative"
                >
                  <div className={`relative text-center space-y-3 p-5 rounded-xl transition-all duration-300 ${
                    item.highlight 
                      ? 'bg-white shadow-2xl scale-105 hover:scale-110' 
                      : 'bg-white/10 backdrop-blur-md hover:bg-white/20 shadow-xl'
                  }`}>
                    
                    {/* Step Number */}
                    <div className={`absolute top-3 ltr:left-3 rtl:right-3 w-7 h-7 rounded-lg ${
                      item.highlight ? 'bg-gradient-to-br from-blue-500 to-blue-600' : 'bg-white/20'
                    } flex items-center justify-center shadow-lg`}>
                      <span className={`text-xs font-bold ${item.highlight ? 'text-white' : 'text-white'}`}>
                        {item.step}
                      </span>
                    </div>

                    {/* Highlight Badge */}
                    {item.highlight && (
                      <div className="absolute -top-2 left-1/2 -translate-x-1/2">
                        <Badge className="bg-gradient-to-r from-blue-500 to-indigo-600 text-white border-0 shadow-xl text-xs py-0.5 px-2">
                          <Sparkles className="w-2.5 h-2.5 ltr:mr-1 rtl:ml-1" />
                          {locale === 'ar' ? 'ذكاء اصطناعي' : 'AI Powered'}
                        </Badge>
                      </div>
                    )}
                    
                    {/* Icon */}
                    <div className="flex justify-center pt-3">
                      <div className={`w-14 h-14 rounded-xl bg-gradient-to-br ${item.highlight ? 'from-blue-500 to-indigo-600' : item.color} flex items-center justify-center shadow-lg`}>
                        <item.icon className="w-7 h-7 text-white" />
                      </div>
                    </div>
                    
                    {/* Content */}
                    <div className="space-y-1">
                      <h3 className={`text-base font-bold ${item.highlight ? 'text-slate-900' : 'text-white'}`}>
                        {item.title}
                      </h3>
                      <p className={`text-xs ${item.highlight ? 'text-slate-600' : 'text-white/80'}`}>
                        {item.sub}
                      </p>
                    </div>
                  </div>
                </motion.div>
              ))}
            </div>

            {/* CTA */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.6, duration: 0.5 }}
              className="flex flex-col sm:flex-row gap-4 justify-center"
            >
              <Button size="lg" className="h-12 px-8 bg-white text-blue-600 hover:bg-gray-50 font-bold rounded-lg shadow-2xl hover:scale-105 transition-transform" asChild>
                <Link href="/projects/new">
                  <FileText className="w-5 h-5 ltr:mr-2 rtl:ml-2" />
                  {t.home.hero.createProjectBtn}
                </Link>
              </Button>
              <Button size="lg" variant="outline" className="h-12 px-8 bg-white/10 hover:bg-white/20 border-white/30 text-white font-bold rounded-lg shadow-xl hover:scale-105 transition-transform" asChild>
                <Link href="/items">
                  <Package className="w-5 h-5 ltr:mr-2 rtl:ml-2" />
                  {t.home.hero.browseItemsBtn}
                </Link>
              </Button>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Content Container for all other sections */}
      <div className="container mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Categories Section - Show only 6 */}
        <section className="py-12">
          <div className="text-center max-w-3xl mx-auto mb-10">
            <Badge variant="outline" className="mb-4 text-sm px-4 py-1.5">
              <Package className="h-4 w-4 ltr:mr-2 rtl:ml-2" />
              {t.home.categories.badge}
            </Badge>
            <h2 className="text-3xl md:text-4xl font-bold tracking-tight mb-4">{t.home.categories.title}</h2>
            <p className="text-lg text-muted-foreground leading-relaxed">
              {t.home.categories.description}
            </p>
          </div>

          {loadingCategories ? (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <Card key={i} className="overflow-hidden">
                  <div className="h-48 bg-muted animate-pulse" />
                  <CardContent className="p-5">
                    <div className="h-6 bg-muted animate-pulse rounded w-3/4 mb-2" />
                    <div className="h-4 bg-muted animate-pulse rounded w-1/2" />
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {categories.slice(0, 6).map((category, index) => (
                <motion.div
                  key={category.id}
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.05 }}
                  viewport={{ once: true }}
                >
                  <Link href={`/items?category=${category.id}`}>
                    <Card className="group overflow-hidden hover:shadow-xl transition-all duration-300 hover:-translate-y-1 border-2 border-transparent hover:border-primary/20 h-full">
                      {/* Category Image */}
                      <div className="relative h-48 overflow-hidden bg-gradient-to-br from-primary/10 to-primary/5">
                        {category.image ? (
                          <img
                            src={category.image}
                            alt={locale === 'ar' ? (category.nameAr || category.name) : category.name}
                            className="h-full w-full object-cover group-hover:scale-110 transition-transform duration-500"
                          />
                        ) : (
                          <div className="h-full w-full flex items-center justify-center text-6xl">
                            📦
                          </div>
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                        
                        {/* Floating Badge */}
                        <div className="absolute top-3 ltr:right-3 rtl:left-3">
                          <Badge className="bg-white/90 text-slate-900 backdrop-blur-sm shadow-lg text-xs">
                            {category._count?.items || 0} {t.common.items}
                          </Badge>
                        </div>
                      </div>
                      
                      {/* Category Info */}
                      <CardContent className="p-5">
                        <div className="flex items-center justify-between">
                          <div className="flex-1">
                            <h3 className="text-lg font-bold group-hover:text-primary transition-colors line-clamp-1">
                              {locale === 'ar' ? (category.nameAr || category.name) : category.name}
                            </h3>
                            {(category.description || category.descriptionAr) && (
                              <p className="text-sm text-muted-foreground mt-1 line-clamp-2">
                                {locale === 'ar' ? (category.descriptionAr || category.description) : category.description}
                              </p>
                            )}
                          </div>
                          <ChevronRight className="h-5 w-5 text-muted-foreground group-hover:text-primary group-hover:translate-x-1 transition-all ltr:group-hover:translate-x-1 rtl:group-hover:-translate-x-1 flex-shrink-0 ltr:ml-2 rtl:mr-2" />
                        </div>
                      </CardContent>
                    </Card>
                  </Link>
                </motion.div>
              ))}
            </div>
          )}

          {categories.length > 6 && (
            <div className="text-center pt-6">
              <Button size="lg" variant="outline" className="rounded-lg h-11 px-7" asChild>
                <Link href="/categories">
                  {t.common.viewAll}
                  <ArrowRight className="h-4 w-4 ltr:ml-2 rtl:mr-2" />
                </Link>
              </Button>
            </div>
          )}
        </section>
      </div>

      {/* Cabin Configurator Section - Full Width */}
      <section className="py-12 bg-gradient-to-br from-orange-50 to-orange-100 dark:from-orange-950 dark:to-orange-900">
        <div className="container mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid lg:grid-cols-2 gap-10 items-center">
            <motion.div
              initial={{ opacity: 0, x: -20 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6 }}
              className="space-y-6"
            >
              <div className="space-y-4">
                <Badge className="bg-orange-50 text-orange-700 dark:bg-orange-900/20 dark:text-orange-300 border-0">
                  {locale === 'ar' ? 'تصميم مخصص' : 'Custom Design'}
                </Badge>
                <h2 className="text-3xl lg:text-4xl font-bold tracking-tight">
                  {locale === 'ar' ? 'صمم كابينة المصعد الخاصة بك' : 'Design Your Elevator Cabin'}
                </h2>
                <p className="text-lg text-muted-foreground leading-relaxed">
                  {locale === 'ar' 
                    ? 'اختر المواد، الألوان، الإضاءة والتشطيبات لكابينة المصعد. احصل على تصور ثلاثي الأبعاد فوري وعروض أسعار من الموردين.'
                    : 'Choose materials, colors, lighting and finishes for your elevator cabin. Get instant 3D visualization and quotes from suppliers.'}
                </p>
              </div>
              
              <div className="space-y-3">
                {[
                  { text: locale === 'ar' ? 'اختر خامات الجدران والأرضيات' : 'Select wall and floor materials', icon: CheckCircle2 },
                  { text: locale === 'ar' ? 'حدد نظام الإضاءة LED' : 'Choose LED lighting system', icon: CheckCircle2 },
                  { text: locale === 'ar' ? 'اختر تصميم الأبواب' : 'Select door design', icon: CheckCircle2 },
                  { text: locale === 'ar' ? 'احصل على عروض أسعار فورية' : 'Get instant quotes', icon: CheckCircle2 },
                ].map((feat, i) => (
                  <motion.div
                    key={i}
                    initial={{ opacity: 0, x: -20 }}
                    whileInView={{ opacity: 1, x: 0 }}
                    viewport={{ once: true }}
                    transition={{ delay: i * 0.1 }}
                    className="flex items-center gap-3 p-3 rounded-lg bg-orange-50 dark:bg-orange-900/10 border border-orange-200 dark:border-orange-800"
                  >
                    <div className="w-7 h-7 rounded-lg bg-orange-500 flex items-center justify-center flex-shrink-0">
                      <feat.icon className="w-4 h-4 text-white" />
                    </div>
                    <span className="font-medium text-sm">{feat.text}</span>
                  </motion.div>
                ))}
              </div>
              
              <Button size="lg" className="h-11 px-7 rounded-lg" asChild>
                <Link href="/projects/new">
                  {locale === 'ar' ? 'ابدأ التصميم' : 'Start Designing'}
                  <ArrowRight className="w-4 h-4 ltr:ml-2 rtl:mr-2 rtl:rotate-180" />
                </Link>
              </Button>
            </motion.div>

            {/* Visual: Configuration UI */}
            <div className="w-full">
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                whileInView={{ opacity: 1, scale: 1 }}
                viewport={{ once: true }}
                transition={{ duration: 0.6 }}
                className="relative w-full max-w-lg mx-auto lg:ml-auto lg:mr-0"
              >
                {/* Decorative Background */}
                <div className="absolute -inset-4 bg-orange-100/50 dark:bg-orange-900/20 rounded-3xl blur-2xl" />
                
                <div className="relative rounded-2xl bg-white dark:bg-slate-900 backdrop-blur-xl border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden">
                  {/* Header */}
                  <div className="flex items-center justify-between bg-orange-500 px-5 py-3">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-lg bg-white/20 flex items-center justify-center">
                        <Settings className="w-5 h-5 text-white" />
                      </div>
                      <span className="font-bold text-white text-sm">
                        {locale === 'ar' ? 'مصمم الكابينة' : 'Cabin Configurator'}
                      </span>
                    </div>
                    <Badge className="bg-white/20 text-white border-white/30 text-xs">
                      {locale === 'ar' ? 'خطوة 2 من 4' : 'Step 2 of 4'}
                    </Badge>
                  </div>

                  <div className="p-5">
                    <div className="space-y-4">
                      {/* Material Selection */}
                      <div className="space-y-2">
                        <label className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-2">
                          <div className="w-1 h-3 bg-orange-500 rounded-full" />
                          {locale === 'ar' ? 'خامة الجدران' : 'Wall Material'}
                        </label>
                        <div className="grid grid-cols-3 gap-2">
                          {[
                            { gradient: 'bg-slate-300', selected: true },
                            { gradient: 'bg-amber-800' },
                            { gradient: 'bg-yellow-200' },
                          ].map((mat, idx) => (
                            <div
                              key={idx}
                              className={`group h-12 rounded-lg ${mat.gradient} cursor-pointer relative transition-all hover:scale-105 ${
                                mat.selected ? 'ring-2 ring-orange-500 ring-offset-2 shadow-lg' : 'opacity-60 hover:opacity-100'
                              }`}
                            >
                              {mat.selected && (
                                <div className="absolute -top-1 -right-1 bg-orange-500 text-white rounded-full p-0.5 shadow-lg">
                                  <Check className="w-3 h-3" />
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Flooring */}
                      <div className="space-y-2">
                        <label className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-2">
                          <div className="w-1 h-3 bg-orange-500 rounded-full" />
                          {locale === 'ar' ? 'الأرضية' : 'Flooring'}
                        </label>
                        <div className="space-y-2">
                          {[
                            { name: locale === 'ar' ? 'جرانيت' : 'Granite', selected: false },
                            { name: locale === 'ar' ? 'PVC' : 'PVC', selected: true },
                          ].map((floor, idx) => (
                            <div
                              key={idx}
                              className={`flex items-center justify-between p-2.5 rounded-lg cursor-pointer transition-all ${
                                floor.selected
                                  ? 'bg-orange-50 dark:bg-orange-900/20 border-2 border-orange-500 shadow-md'
                                  : 'bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-orange-300'
                              }`}
                            >
                              <span className={`text-sm font-medium ${floor.selected ? 'text-orange-700 dark:text-orange-300' : 'text-slate-600 dark:text-slate-400'}`}>
                                {floor.name}
                              </span>
                              <div className={`w-5 h-5 rounded-full border-2 ${floor.selected ? 'border-orange-500 bg-orange-500' : 'border-slate-300'} flex items-center justify-center`}>
                                {floor.selected && <Check className="w-3 h-3 text-white" />}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Lighting */}
                      <div className="space-y-2">
                        <label className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-2">
                          <div className="w-1 h-3 bg-orange-500 rounded-full" />
                          {locale === 'ar' ? 'الإضاءة' : 'Lighting'}
                        </label>
                        <div className="flex gap-2">
                          {['Warm', 'Cool', 'RGB'].map((light, idx) => (
                            <div
                              key={idx}
                              className={`flex-1 p-2 rounded-lg text-center text-xs font-medium cursor-pointer transition-all ${
                                idx === 1
                                  ? 'bg-orange-500 text-white shadow-md'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
                              }`}
                            >
                              {light}
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </motion.div>
            </div>
          </div>
        </div>
      </section>

      <div className="container mx-auto px-4 sm:px-6 lg:px-8">
        {/* Most Requested Products - Show Only 6 */}
        {featuredItems.length > 0 && (
          <section className="py-12">
            <div className="text-center max-w-3xl mx-auto mb-8">
              <Badge variant="outline" className="mb-4 text-sm px-4 py-1.5">
                <TrendingUp className="h-4 w-4 ltr:mr-2 rtl:ml-2" />
                {t.home.featured.badge}
              </Badge>
              <h2 className="text-3xl md:text-4xl font-bold tracking-tight mb-4">{t.home.featured.title}</h2>
              <p className="text-lg text-muted-foreground leading-relaxed">
                {t.home.featured.description}
              </p>
            </div>
            <ProductGrid items={featuredItems.slice(0, 6)} />
            {featuredItems.length > 6 && (
              <div className="text-center pt-6">
                <Button size="lg" variant="outline" className="rounded-lg h-11 px-7" asChild>
                  <Link href="/items?featured=true">
                    {t.common.viewAll}
                    <ArrowRight className="h-4 w-4 ltr:ml-2 rtl:mr-2" />
                  </Link>
                </Button>
              </div>
            )}
          </section>
        )}
      </div>

      {/* Why Choose Us - Full Width with Customized Colors */}
      <section className="py-12">
        <div className="relative overflow-hidden bg-gradient-to-br from-indigo-500 via-purple-500 to-pink-500 dark:from-indigo-600 dark:via-purple-600 dark:to-pink-600 py-12 md:py-16">
          <div className="absolute inset-0 bg-[linear-gradient(to_right,#ffffff0a_1px,transparent_1px),linear-gradient(to_bottom,#ffffff0a_1px,transparent_1px)] bg-[size:4rem_4rem] opacity-30" />
          <div className="relative container mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-3xl mx-auto mb-10">
              <Badge className="mb-4 bg-white/20 text-white border-white/30 backdrop-blur-sm text-sm px-4 py-1.5">
                {t.home.benefits.badge}
              </Badge>
              <h2 className="text-3xl md:text-4xl font-bold tracking-tight mb-4 text-white">
                {t.home.benefits.title}
              </h2>
              <p className="text-lg text-white/90 leading-relaxed">
                {t.home.benefits.description}
              </p>
            </div>

            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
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
                    <Card className="h-full bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm hover:shadow-xl transition-all duration-300 hover:-translate-y-1 group border-0">
                      <CardContent className="p-6">
                        <div className="inline-flex items-center justify-center w-14 h-14 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 mb-4 group-hover:scale-110 transition-transform shadow-lg">
                          <Icon className="h-7 w-7 text-white" />
                        </div>
                        <h3 className="text-lg font-semibold mb-2 group-hover:text-indigo-600 transition-colors">{benefit.title}</h3>
                        <p className="text-sm text-muted-foreground leading-relaxed">
                          {benefit.description}
                        </p>
                      </CardContent>
                    </Card>
                  </motion.div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      <div className="container mx-auto px-4 sm:px-6 lg:px-8">
        {/* Trusted Suppliers - Logos Only, 6 per row */}
        {featuredTraders.length > 0 && (
          <section className="py-12">
            <div className="text-center max-w-3xl mx-auto mb-8">
              <Badge variant="outline" className="mb-4 text-sm px-4 py-1.5">
                <Shield className="h-4 w-4 ltr:mr-2 rtl:ml-2" />
                {t.home.suppliers.badge}
              </Badge>
              <h2 className="text-3xl md:text-4xl font-bold tracking-tight mb-4">{t.home.suppliers.title}</h2>
              <p className="text-lg text-muted-foreground leading-relaxed">
                {t.home.suppliers.description}
              </p>
            </div>
            
            {/* Centered grid that adapts to number of traders */}
            <div className={`flex justify-center items-center ${featuredTraders.length <= 3 ? 'max-w-2xl mx-auto' : ''}`}>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-6 w-full">
                {featuredTraders.slice(0, 6).map((trader, index) => (
                  <motion.div
                    key={trader.id}
                    initial={{ opacity: 0, scale: 0.9 }}
                    whileInView={{ opacity: 1, scale: 1 }}
                    transition={{ delay: index * 0.05 }}
                    viewport={{ once: true }}
                    className="flex justify-center"
                  >
                    <Link href={`/traders/${trader.id}`} className="block w-full">
                      <div className="group relative overflow-hidden hover:shadow-lg transition-all duration-300 hover:-translate-y-1 rounded-xl p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-primary/30 h-32 flex items-center justify-center">
                        {trader.logo ? (
                          <img
                            src={trader.logo}
                            alt={trader.companyName}
                            className="max-w-full max-h-full object-contain group-hover:scale-110 transition-transform duration-300 filter grayscale group-hover:grayscale-0"
                          />
                        ) : (
                          <div className="flex items-center justify-center">
                            <div className="w-16 h-16 rounded-xl bg-gradient-to-br from-primary/20 to-primary/10 flex items-center justify-center ring-2 ring-primary/20 group-hover:ring-primary/40 transition-all group-hover:scale-110">
                              <span className="text-2xl font-bold text-primary">
                                {trader.companyName.charAt(0)}
                              </span>
                            </div>
                          </div>
                        )}
                        
                        {/* Rating badge */}
                        {trader.rating && trader.rating > 0 && (
                          <div className="absolute top-2 ltr:right-2 rtl:left-2 opacity-0 group-hover:opacity-100 transition-opacity">
                            <Badge className="bg-yellow-500 text-white border-0 text-xs px-2 py-0.5">
                              <Star className="w-3 h-3 ltr:mr-1 rtl:ml-1 fill-current" />
                              {trader.rating.toFixed(1)}
                            </Badge>
                          </div>
                        )}
                      </div>
                    </Link>
                  </motion.div>
                ))}
              </div>
            </div>
            
            <div className="text-center pt-6">
              <Button variant="outline" className="rounded-lg h-11 px-7" asChild>
                <Link href="/traders">
                  {t.common.viewAll}
                  <ArrowRight className="h-4 w-4 ltr:ml-2 rtl:mr-2" />
                </Link>
              </Button>
            </div>
          </section>
        )}

        {/* Final CTA - Compact & Customized */}
        <section className="py-12">
          <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-blue-600 via-indigo-600 to-purple-600 text-center text-primary-foreground shadow-xl">
            <div className="absolute inset-0 bg-[linear-gradient(to_right,#ffffff0a_1px,transparent_1px),linear-gradient(to_bottom,#ffffff0a_1px,transparent_1px)] bg-[size:4rem_4rem] opacity-30" />
            <div className="relative px-6 py-12 md:px-10 md:py-16">
              <div className="max-w-3xl mx-auto space-y-6">
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                >
                  <Badge className="mb-4 bg-white/20 text-white border-white/30 backdrop-blur-sm text-sm px-4 py-1.5">
                    <Sparkles className="h-4 w-4 ltr:mr-2 rtl:ml-2" />
                    {t.home.hero.badge}
                  </Badge>
                  <h2 className="text-3xl font-bold sm:text-4xl mb-4 text-white">
                    {t.home.cta.title}
                  </h2>
                  <p className="text-base md:text-lg text-white/90 leading-relaxed max-w-2xl mx-auto">
                    {t.home.cta.description}
                  </p>
                </motion.div>
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.2 }}
                  viewport={{ once: true }}
                  className="flex flex-col sm:flex-row gap-4 justify-center"
                >
                  <Button size="lg" variant="secondary" className="h-12 px-8 rounded-lg shadow-xl font-semibold hover:scale-105 transition-transform" asChild>
                    <Link href="/projects/new">
                      <FileText className="h-5 w-5 ltr:mr-2 rtl:ml-2" />
                      {t.home.cta.uploadBtn}
                    </Link>
                  </Button>
                  <Button size="lg" variant="outline" className="h-12 px-8 rounded-lg bg-white/10 hover:bg-white/20 border-white/30 text-white font-semibold hover:scale-105 transition-transform" asChild>
                    <Link href="/register">
                      {t.home.cta.createAccountBtn}
                      <ArrowRight className="h-5 w-5 ltr:ml-2 rtl:mr-2" />
                    </Link>
                  </Button>
                </motion.div>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
