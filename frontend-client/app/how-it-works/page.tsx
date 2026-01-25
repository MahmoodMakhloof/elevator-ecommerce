"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useI18n } from "@/lib/i18n";
import {
  ShoppingCart,
  FileText,
  CheckCircle2,
  ArrowRight,
  MessageSquare,
  Clock,
  TrendingUp,
  Shield,
  Package,
  Users,
  Sparkles,
  Zap,
  Cpu,
  Settings,
  Cog,
  DoorOpen,
  ArrowUp,
  Check,
} from "lucide-react";
import { Method1Flow } from "@/components/how-it-works/Method1Flow";

// --- Animation Variants ---
const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.15 },
  },
};

const itemVariants = {
  hidden: { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.5 } },
};

export default function HowItWorksPage() {
  const { t, locale, dir } = useI18n();
  const isRTL = dir === 'rtl';

  const benefits = [
    {
      icon: Clock,
      title: t.howItWorks.benefit1.title,
      description: t.howItWorks.benefit1.description,
    },
    {
      icon: TrendingUp,
      title: t.howItWorks.benefit2.title,
      description: t.howItWorks.benefit2.description,
    },
    {
      icon: Shield,
      title: t.howItWorks.benefit3.title,
      description: t.howItWorks.benefit3.description,
    },
    {
      icon: MessageSquare,
      title: t.howItWorks.benefit4.title,
      description: t.howItWorks.benefit4.description,
    },
  ];

  return (
    <div className="min-h-screen pb-20 overflow-x-hidden -mx-4 sm:-mx-6 lg:-mx-8 -my-4 sm:-my-6 lg:-my-8" dir={dir}>

      {/* --- 1. HERO SECTION --- */}
      <section className="relative pt-24 pb-20 overflow-hidden bg-gradient-to-b from-slate-50 to-white dark:from-slate-900 dark:to-slate-950">
        {/* Subtle Background Pattern */}
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#8080800a_1px,transparent_1px),linear-gradient(to_bottom,#8080800a_1px,transparent_1px)] bg-[size:4rem_4rem] opacity-50" />

        <div className="container relative z-10 px-4 md:px-6 mx-auto">
          <motion.div
            initial="hidden"
            animate="visible"
            variants={containerVariants}
            className="text-center max-w-4xl mx-auto space-y-8"
          >
            <motion.div variants={itemVariants} className="flex justify-center">
              <Badge className={`px-4 py-2 rounded-full bg-blue-50 text-blue-700 dark:bg-blue-900/20 dark:text-blue-300 border-blue-200 dark:border-blue-800 ${isRTL ? 'flex-row-reverse' : ''}`}>
                <Sparkles className={`w-3.5 h-3.5 inline-block ${isRTL ? 'mr-0 ml-2' : 'mr-2'}`} />
                {t.howItWorks.badge}
              </Badge>
            </motion.div>

            <motion.h1
              variants={itemVariants}
              className="text-4xl md:text-6xl font-bold tracking-tight text-slate-900 dark:text-white"
            >
              {t.howItWorks.title}
            </motion.h1>

            <motion.p
              variants={itemVariants}
              className="text-lg md:text-xl text-slate-600 dark:text-slate-400 leading-relaxed max-w-2xl mx-auto"
            >
              {t.howItWorks.description}
            </motion.p>

            <motion.div variants={itemVariants} className="flex flex-col sm:flex-row gap-4 justify-center pt-6">
              <Button size="lg" className="h-12 px-8 rounded-lg" asChild>
                <Link href="/items" className={isRTL ? 'flex-row-reverse' : ''}>
                  <ShoppingCart className={`h-5 w-5 ${isRTL ? 'mr-0 ml-2' : 'mr-2'}`} />
                  {t.howItWorks.startShopping}
                </Link>
              </Button>
              <Button size="lg" variant="outline" className="h-12 px-8 rounded-lg" asChild>
                <Link href="/projects/new" className={isRTL ? 'flex-row-reverse' : ''}>
                  <FileText className={`h-5 w-5 ${isRTL ? 'mr-0 ml-2' : 'mr-2'}`} />
                  {t.howItWorks.createProject}
                </Link>
              </Button>
            </motion.div>
          </motion.div>
        </div>
      </section>

      <div className="container mx-auto px-4 md:px-6 space-y-16 mt-12">

        {/* --- 2. OPTION 1: SHOPPING --- */}
        <Method1Flow t={t} locale={locale} isRTL={isRTL} />

        {/* --- SEO SEPARATOR 1: Shopping Method Details --- */}
        <section className="py-16">
          <div className="max-w-6xl mx-auto">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
            >
              <div className={`grid md:grid-cols-2 gap-8 items-start ${isRTL ? 'text-right' : 'text-left'}`}>
                {/* Text Content */}
                <div className="space-y-6">
                  <div className="space-y-3">
                    <Badge className="bg-blue-50 text-blue-700 dark:bg-blue-900/20 dark:text-blue-300 border-0">
                      {locale === 'ar' ? 'التسوق المباشر' : 'Direct Shopping'}
                    </Badge>
                    <h3 className="text-2xl md:text-3xl font-bold text-slate-900 dark:text-white leading-tight">
                      {locale === 'ar'
                        ? 'قطع غيار الأسانسير جاهزة للشراء الفوري'
                        : 'Elevator Spare Parts Ready for Immediate Purchase'}
                    </h3>
                  </div>
                  <p className="text-lg text-slate-600 dark:text-slate-400 leading-relaxed">
                    {locale === 'ar'
                      ? 'تصفح كتالوج شامل يضم آلاف قطع غيار المصاعد والأسانسيرات من موردين معتمدين. ابحث عن القطعة المطلوبة بالاسم أو الكود، قارن الأسعار بين الموردين، واطلب مباشرة بضغطة زر.'
                      : 'Browse a comprehensive catalog of thousands of elevator and lift spare parts from certified suppliers. Search for parts by name or code, compare prices between suppliers, and order directly with one click.'}
                  </p>
                  
                  {/* Key Features */}
                  <div className="grid gap-4 pt-4">
                    {[
                      {
                        title: locale === 'ar' ? 'محركات الجر والرفع' : 'Traction & Hoisting Motors',
                        desc: locale === 'ar' ? 'محركات VVVF، محركات تيار مستمر، علب تروس' : 'VVVF motors, DC motors, gearboxes'
                      },
                      {
                        title: locale === 'ar' ? 'أنظمة التحكم والسلامة' : 'Control & Safety Systems',
                        desc: locale === 'ar' ? 'لوحات تحكم، حساسات، أجهزة السلامة' : 'Control panels, sensors, safety devices'
                      },
                      {
                        title: locale === 'ar' ? 'الأبواب والكابينة' : 'Doors & Cabin Parts',
                        desc: locale === 'ar' ? 'أبواب أوتوماتيك، أرضيات، إضاءة LED' : 'Automatic doors, flooring, LED lighting'
                      }
                    ].map((item, idx) => (
                      <div key={idx} className={`flex gap-3 ${isRTL ? 'flex-row-reverse' : ''}`}>
                        <div className="w-1.5 h-1.5 rounded-full bg-blue-500 mt-2 flex-shrink-0" />
                        <div>
                          <h4 className="font-semibold text-slate-900 dark:text-white">{item.title}</h4>
                          <p className="text-sm text-slate-600 dark:text-slate-400">{item.desc}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Stats/Features Grid */}
                <div className="grid grid-cols-2 gap-4">
                  {[
                    { 
                      icon: Package, 
                      value: '12,000+', 
                      label: locale === 'ar' ? 'قطعة غيار' : 'Spare Parts',
                      color: 'bg-blue-500'
                    },
                    { 
                      icon: Users, 
                      value: '250+', 
                      label: locale === 'ar' ? 'مورد معتمد' : 'Certified Suppliers',
                      color: 'bg-blue-500'
                    },
                    { 
                      icon: Clock, 
                      value: '24/7', 
                      label: locale === 'ar' ? 'خدمة عملاء' : 'Customer Service',
                      color: 'bg-blue-500'
                    },
                    { 
                      icon: Shield, 
                      value: '100%', 
                      label: locale === 'ar' ? 'ضمان الجودة' : 'Quality Guarantee',
                      color: 'bg-blue-500'
                    }
                  ].map((stat, idx) => (
                    <motion.div
                      key={idx}
                      initial={{ opacity: 0, scale: 0.9 }}
                      whileInView={{ opacity: 1, scale: 1 }}
                      transition={{ delay: idx * 0.1 }}
                      viewport={{ once: true }}
                      className="bg-white dark:bg-slate-800 rounded-2xl p-6 border border-slate-200 dark:border-slate-700 hover:shadow-lg transition-shadow"
                    >
                      <div className={`w-12 h-12 rounded-xl ${stat.color} flex items-center justify-center mb-4`}>
                        <stat.icon className="w-6 h-6 text-white" />
                      </div>
                      <div className="text-3xl font-bold text-slate-900 dark:text-white mb-1">{stat.value}</div>
                      <div className="text-sm text-slate-600 dark:text-slate-400">{stat.label}</div>
                    </motion.div>
                  ))}
                </div>
              </div>
            </motion.div>
          </div>
        </section>

        {/* --- 3. OPTION 2: AUTO BOM (Project Based) --- */}
        <section className="relative max-w-6xl mx-auto">
          <div className="relative rounded-3xl overflow-hidden bg-gradient-to-br from-orange-500 to-orange-600 dark:from-orange-600 dark:to-orange-700">
            <div className="relative z-10 py-16 px-6 md:px-12">
              
              {/* Header */}
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                className="text-center space-y-6 mb-16"
              >
                <Badge className="bg-white/20 text-white border-0 backdrop-blur-sm">
                  <Zap className={`w-4 h-4 ${isRTL ? 'mr-0 ml-2' : 'mr-2'}`} />
                  {t.howItWorks.option2.whenToUse}
                </Badge>
                <h2 className="text-3xl md:text-4xl lg:text-5xl font-bold text-white leading-tight">
                  {t.howItWorks.option2.title}
                </h2>
                <p className="text-white/90 text-base md:text-lg max-w-3xl mx-auto leading-relaxed">
                  {t.howItWorks.option2.description}
                </p>
              </motion.div>

              {/* Process Flow - Clean Cards */}
              <div className="grid md:grid-cols-3 gap-6">
                {[
                  {
                    icon: FileText,
                    title: t.howItWorks.option2.step1,
                    sub: locale === 'ar' ? 'حدد المواصفات' : 'Define Specs',
                    color: 'bg-blue-500',
                    step: '1'
                  },
                  {
                    icon: Cpu,
                    title: locale === 'ar' ? 'توليد تلقائي' : 'AI Generation',
                    sub: locale === 'ar' ? 'قائمة مواد تلقائية' : 'Auto-BOM Created',
                    highlight: true,
                    color: 'bg-white',
                    step: '2'
                  },
                  {
                    icon: Users,
                    title: t.howItWorks.option2.step3,
                    sub: locale === 'ar' ? 'استلم العروض' : 'Receive Bids',
                    color: 'bg-green-500',
                    step: '3'
                  }
                ].map((item, i) => (
                  <motion.div
                    key={i}
                    initial={{ opacity: 0, y: 30 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.15, duration: 0.5 }}
                    viewport={{ once: true }}
                    className="relative"
                  >
                    <div className={`relative text-center space-y-6 p-8 rounded-2xl transition-all duration-300 ${
                      item.highlight 
                        ? 'bg-white shadow-2xl scale-105' 
                        : 'bg-white/10 backdrop-blur-sm hover:bg-white/20'
                    }`}>
                      
                      {/* Step Number */}
                      <div className={`absolute top-4 ${isRTL ? 'right-4' : 'left-4'} w-8 h-8 rounded-lg ${
                        item.highlight ? 'bg-orange-500' : 'bg-white/20'
                      } flex items-center justify-center`}>
                        <span className={`text-sm font-bold ${item.highlight ? 'text-white' : 'text-white'}`}>
                          {item.step}
                        </span>
                      </div>

                      {/* Highlight Badge */}
                      {item.highlight && (
                        <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                          <Badge className="bg-orange-500 text-white border-0 shadow-lg">
                            <Sparkles className="w-3 h-3 mr-1" />
                            {locale === 'ar' ? 'ذكاء اصطناعي' : 'AI Powered'}
                          </Badge>
                        </div>
                      )}
                      
                      {/* Icon */}
                      <div className="flex justify-center pt-4">
                        <div className={`w-20 h-20 rounded-2xl ${item.highlight ? 'bg-orange-500' : item.color} flex items-center justify-center shadow-lg`}>
                          <item.icon className="w-10 h-10 text-white" />
                        </div>
                      </div>
                      
                      {/* Content */}
                      <div className="space-y-2">
                        <h3 className={`text-xl font-bold ${item.highlight ? 'text-slate-900' : 'text-white'}`}>
                          {item.title}
                        </h3>
                        <p className={`text-sm ${item.highlight ? 'text-slate-600' : 'text-white/80'}`}>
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
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                className="text-center mt-12"
              >
                <Button size="lg" className="h-12 px-8 bg-white text-orange-600 hover:bg-slate-50 font-semibold rounded-lg shadow-xl" asChild>
                  <Link href="/projects/new" className={isRTL ? 'flex-row-reverse' : ''}>
                    {t.howItWorks.createProject}
                    <ArrowRight className={`w-5 h-5 ${isRTL ? 'mr-2 ml-0 rotate-180' : 'ml-2'}`} />
                  </Link>
                </Button>
              </motion.div>
            </div>
          </div>
        </section>

        {/* --- SEO SEPARATOR 2: Auto BOM Details --- */}
        <section className="py-16">
          <div className="max-w-6xl mx-auto">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
            >
              <div className={`grid md:grid-cols-2 gap-12 items-center ${isRTL ? 'text-right' : 'text-left'}`}>
                {/* Visual Side */}
                <div className={`${isRTL ? 'md:order-2' : 'md:order-1'}`}>
                  <div className="relative">
                    <div className="absolute -inset-4 bg-purple-100/50 dark:bg-purple-900/20 rounded-3xl blur-2xl" />
                    <div className="relative bg-white dark:bg-slate-800 rounded-2xl p-8 border border-slate-200 dark:border-slate-700 shadow-xl">
                      <div className="space-y-4">
                        <div className={`flex items-center gap-3 ${isRTL ? 'flex-row-reverse' : ''}`}>
                          <div className="w-10 h-10 rounded-lg bg-purple-500 flex items-center justify-center">
                            <Cpu className="w-5 h-5 text-white" />
                          </div>
                          <span className="font-bold text-slate-900 dark:text-white">
                            {locale === 'ar' ? 'نظام BOM الذكي' : 'Smart BOM System'}
                          </span>
                        </div>
                        
                        {/* Sample BOM Items */}
                        <div className="space-y-2 pt-4">
                          {[
                            { name: locale === 'ar' ? 'محرك جر 1000 كجم' : 'Traction Motor 1000kg', qty: '1' },
                            { name: locale === 'ar' ? 'كابل فولاذي 8mm' : 'Steel Cable 8mm', qty: '120m' },
                            { name: locale === 'ar' ? 'لوحة تحكم VVVF' : 'VVVF Control Panel', qty: '1' },
                            { name: locale === 'ar' ? 'باب أوتوماتيك' : 'Automatic Door', qty: '6' }
                          ].map((item, idx) => (
                            <div key={idx} className={`flex justify-between items-center p-3 bg-slate-50 dark:bg-slate-900 rounded-lg ${isRTL ? 'flex-row-reverse' : ''}`}>
                              <span className="text-sm text-slate-700 dark:text-slate-300">{item.name}</span>
                              <Badge variant="outline" className="text-xs">{item.qty}</Badge>
                            </div>
                          ))}
                        </div>
                        
                        <div className="pt-4 border-t border-slate-200 dark:border-slate-700">
                          <div className={`flex justify-between items-center ${isRTL ? 'flex-row-reverse' : ''}`}>
                            <span className="text-sm font-medium text-slate-600 dark:text-slate-400">
                              {locale === 'ar' ? 'إجمالي القطع' : 'Total Items'}
                            </span>
                            <span className="text-lg font-bold text-purple-600">47 {locale === 'ar' ? 'قطعة' : 'items'}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Text Content */}
                <div className={`space-y-6 ${isRTL ? 'md:order-1' : 'md:order-2'}`}>
                  <div className="space-y-3">
                    <Badge className="bg-orange-50 text-orange-700 dark:bg-orange-900/20 dark:text-orange-300 border-0">
                      {locale === 'ar' ? 'مشاريع المصاعد' : 'Elevator Projects'}
                    </Badge>
                    <h3 className="text-2xl md:text-3xl font-bold text-slate-900 dark:text-white leading-tight">
                      {locale === 'ar'
                        ? 'نظام BOM تلقائي لمشاريع تركيب المصاعد'
                        : 'Automated BOM System for Elevator Installation Projects'}
                    </h3>
                  </div>
                  <p className="text-base text-slate-600 dark:text-slate-400 leading-relaxed">
                    {locale === 'ar'
                      ? 'حدد مواصفات المصعد المطلوب (الحمولة، عدد الأدوار، السرعة) ودع الذكاء الاصطناعي يولد قائمة مواد كاملة (Bill of Materials) تشمل جميع القطع المطلوبة للتركيب. يستلم الموردون المشروع ويقدمون عروض أسعار تنافسية.'
                      : 'Specify your elevator requirements (capacity, floors, speed) and let AI generate a complete Bill of Materials including all parts needed for installation. Suppliers receive the project and submit competitive quotes.'}
                  </p>
                  
                  {/* Project Types */}
                  <div className="space-y-3 pt-4">
                    <h4 className="font-semibold text-slate-900 dark:text-white">
                      {locale === 'ar' ? 'أنواع المشاريع المدعومة:' : 'Supported Project Types:'}
                    </h4>
                    <div className="grid gap-3">
                      {[
                        { icon: Users, text: locale === 'ar' ? 'أسانسير ركاب (Passenger Elevator)' : 'Passenger Elevator' },
                        { icon: Package, text: locale === 'ar' ? 'مصعد بضائع (Freight Lift)' : 'Freight Lift' },
                        { icon: DoorOpen, text: locale === 'ar' ? 'مصعد بانوراما (Panoramic Elevator)' : 'Panoramic Elevator' },
                        { icon: ArrowUp, text: locale === 'ar' ? 'تحديث مصاعد قديمة (Modernization)' : 'Elevator Modernization' }
                      ].map((type, idx) => (
                        <div key={idx} className={`flex items-center gap-3 text-slate-700 dark:text-slate-300 ${isRTL ? 'flex-row-reverse' : ''}`}>
                          <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-900/20 flex items-center justify-center flex-shrink-0">
                            <type.icon className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                          </div>
                          <span className="text-sm">{type.text}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        </section>

        {/* --- 4. OPTION 3: CABIN CONFIGURATOR --- */}
        <section className="relative max-w-6xl mx-auto">
          <div className="grid lg:grid-cols-2 gap-12 items-start">

            <motion.div
              initial={{ opacity: 0, x: isRTL ? 20 : -20 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6 }}
              className={`space-y-8 ${isRTL ? 'order-2 lg:order-1 text-right' : 'order-2 lg:order-1'}`}
            >
              <div className="space-y-5">
                <Badge className="bg-orange-50 text-orange-700 dark:bg-orange-900/20 dark:text-orange-300 border-0">
                  {t.howItWorks.option3.whenToUse}
                </Badge>
                <h2 className="text-3xl lg:text-4xl font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
                  {t.howItWorks.option3.title}
                </h2>
                <p className="text-lg text-slate-600 dark:text-slate-400 leading-relaxed">
                  {t.howItWorks.option3.description}
                </p>
              </div>
              
              <div className="space-y-4">
                {[
                  { text: t.howItWorks.option3.step1, icon: CheckCircle2 },
                  { text: t.howItWorks.option3.step2, icon: CheckCircle2 },
                  { text: t.howItWorks.option3.step3, icon: CheckCircle2 },
                  { text: t.howItWorks.option3.step5, icon: CheckCircle2 },
                ].map((feat, i) => (
                  <motion.div
                    key={i}
                    initial={{ opacity: 0, x: isRTL ? -20 : 20 }}
                    whileInView={{ opacity: 1, x: 0 }}
                    viewport={{ once: true }}
                    transition={{ delay: i * 0.1 }}
                    className={`flex items-center gap-4 p-4 rounded-lg bg-orange-50 dark:bg-orange-900/10 border border-orange-200 dark:border-orange-800 ${isRTL ? 'flex-row-reverse' : ''}`}
                  >
                    <div className="w-8 h-8 rounded-lg bg-orange-500 flex items-center justify-center flex-shrink-0">
                      <feat.icon className="w-5 h-5 text-white" />
                    </div>
                    <span className="font-medium text-slate-700 dark:text-slate-300">{feat.text}</span>
                  </motion.div>
                ))}
              </div>
              
              <Button size="lg" className="mt-6 h-12 px-8 rounded-lg" asChild>
                <Link href="/projects/new" className={isRTL ? 'flex-row-reverse' : ''}>
                  {t.howItWorks.designCabin}
                  <ArrowRight className={`w-5 h-5 ${isRTL ? 'mr-2 ml-0 rotate-180' : 'ml-2'}`} />
                </Link>
              </Button>
            </motion.div>

            {/* Visual: Enhanced Configuration UI - Shorter & Full Width on Mobile */}
            <div className={`w-full ${isRTL ? 'order-1 lg:order-2' : 'order-1 lg:order-2'}`}>
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                whileInView={{ opacity: 1, scale: 1 }}
                viewport={{ once: true }}
                transition={{ duration: 0.6 }}
                className={`relative w-full max-w-lg mx-auto ${isRTL ? 'lg:mr-auto lg:ml-0' : 'lg:ml-auto lg:mr-0'}`}
              >
                {/* Decorative Background */}
                <div className="absolute -inset-4 bg-orange-100/50 dark:bg-orange-900/20 rounded-[3rem] blur-2xl" />
                
                <div className="relative rounded-3xl bg-white/90 dark:bg-slate-900/90 backdrop-blur-xl border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden">
                  {/* Header */}
                  <div className={`flex items-center justify-between bg-orange-500 px-6 py-4 ${isRTL ? 'flex-row-reverse' : ''}`}>
                    <div className={`flex items-center gap-3 ${isRTL ? 'flex-row-reverse' : ''}`}>
                      <div className="w-10 h-10 rounded-lg bg-white/20 flex items-center justify-center">
                        <Settings className="w-5 h-5 text-white" />
                      </div>
                      <span className="font-bold text-white text-base">
                        {locale === 'ar' ? 'مصمم الكابينة' : 'Cabin Configurator'}
                      </span>
                    </div>
                    <Badge className="bg-white/20 text-white border-white/30 text-xs">
                      {locale === 'ar' ? 'خطوة 2 من 4' : 'Step 2 of 4'}
                    </Badge>
                  </div>

                  <div className="p-6">
                    <div className="space-y-5">
                      {/* Material Selection */}
                      <div className="space-y-3">
                        <label className={`text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-2 ${isRTL ? 'flex-row-reverse' : ''}`}>
                          <div className="w-1 h-3 bg-orange-500 rounded-full" />
                          {locale === 'ar' ? 'خامة الجدران' : 'Wall Material'}
                        </label>
                        <div className="grid grid-cols-3 gap-3">
                          {[
                            { gradient: 'bg-slate-300', selected: true },
                            { gradient: 'bg-amber-800' },
                            { gradient: 'bg-yellow-200' },
                          ].map((mat, idx) => (
                            <div
                              key={idx}
                              className={`group h-14 rounded-lg ${mat.gradient} cursor-pointer relative transition-all hover:scale-105 ${
                                mat.selected ? 'ring-2 ring-orange-500 ring-offset-2 shadow-lg' : 'opacity-60 hover:opacity-100'
                              }`}
                            >
                              {mat.selected && (
                                <div className={`absolute -top-1 bg-orange-500 text-white rounded-full p-0.5 shadow-lg ${isRTL ? '-left-1' : '-right-1'}`}>
                                  <Check className="w-3 h-3" />
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Flooring */}
                      <div className="space-y-3">
                        <label className={`text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-2 ${isRTL ? 'flex-row-reverse' : ''}`}>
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
                              className={`flex items-center justify-between p-3 rounded-lg cursor-pointer transition-all ${
                                floor.selected
                                  ? 'bg-orange-50 dark:bg-orange-900/20 border-2 border-orange-500 shadow-md'
                                  : 'bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-orange-300'
                              } ${isRTL ? 'flex-row-reverse' : ''}`}
                            >
                              <span className={`text-sm font-medium ${floor.selected ? 'text-orange-700 dark:text-orange-300' : 'text-slate-600 dark:text-slate-400'}`}>
                                {floor.name}
                              </span>
                              <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                                floor.selected ? 'border-orange-500 bg-orange-500' : 'border-slate-300 dark:border-slate-600'
                              }`}>
                                {floor.selected && <div className="w-2 h-2 rounded-full bg-white" />}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Summary */}
                      <div className="bg-slate-50 dark:bg-slate-800 rounded-xl p-5 border border-slate-200 dark:border-slate-700 space-y-4">
                        <div className={`flex items-center gap-2 ${isRTL ? 'flex-row-reverse' : ''}`}>
                          <div className="w-7 h-7 rounded-lg bg-orange-500 flex items-center justify-center">
                            <Sparkles className="w-4 h-4 text-white" />
                          </div>
                          <h4 className="font-bold text-slate-900 dark:text-white text-base">
                            {locale === 'ar' ? 'ملخص التصميم' : 'Summary'}
                          </h4>
                        </div>
                        
                        <div className="space-y-2">
                          {[
                            { label: locale === 'ar' ? 'النوع' : 'Type', value: locale === 'ar' ? 'ركاب' : 'Passenger' },
                            { label: locale === 'ar' ? 'الحمولة' : 'Capacity', value: locale === 'ar' ? '6 أشخاص' : '6 Persons' },
                          ].map((item, idx) => (
                            <div key={idx} className={`flex justify-between text-sm py-2 border-b border-slate-200 dark:border-slate-700 last:border-0 ${isRTL ? 'flex-row-reverse' : ''}`}>
                              <span className="text-slate-500 dark:text-slate-400">{item.label}</span>
                              <span className="font-medium text-slate-900 dark:text-white">{item.value}</span>
                            </div>
                          ))}
                        </div>
                        
                        <div className={`pt-3 border-t-2 border-dashed border-slate-300 dark:border-slate-600 flex justify-between items-center ${isRTL ? 'flex-row-reverse' : ''}`}>
                          <span className="font-bold text-slate-900 dark:text-white text-sm">{locale === 'ar' ? 'التقدير' : 'Estimated'}</span>
                          <div className={isRTL ? 'text-left' : 'text-right'}>
                            <div className="text-2xl font-bold text-orange-600">
                              --,--
                            </div>
                            <div className="text-xs text-slate-500">{locale === 'ar' ? 'ج.م' : 'EGP'}</div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </motion.div>
            </div>
          </div>
        </section>

        {/* --- SEO SEPARATOR 3: Cabin Configurator Details --- */}
        <section className="py-16">
          <div className="max-w-6xl mx-auto">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
            >
              <div className="text-center mb-12">
                <Badge className="bg-orange-50 text-orange-700 dark:bg-orange-900/20 dark:text-orange-300 border-0 mb-4">
                  {locale === 'ar' ? 'تصميم الكابينة' : 'Cabin Design'}
                </Badge>
                <h3 className="text-2xl md:text-3xl font-bold text-slate-900 dark:text-white mb-4 leading-tight">
                  {locale === 'ar'
                    ? 'صمم كابينة الأسانسير بالمواصفات المطلوبة'
                    : 'Design Your Elevator Cabin with Custom Specifications'}
                </h3>
                <p className="text-base text-slate-600 dark:text-slate-400 max-w-3xl mx-auto leading-relaxed">
                  {locale === 'ar'
                    ? 'أداة تصميم تفاعلية تتيح لك اختيار جميع مكونات كابينة المصعد - من خامات الجدران والأرضيات إلى الإضاءة وأزرار التحكم. احصل على تقدير فوري للتكلفة وقائمة مواد تفصيلية.'
                    : 'Interactive design tool that lets you choose all elevator cabin components - from wall materials and flooring to lighting and control buttons. Get instant cost estimates and detailed material lists.'}
                </p>
              </div>

              {/* Configuration Options Grid */}
              <div className="grid md:grid-cols-3 gap-6">
                {[
                  {
                    icon: Settings,
                    title: locale === 'ar' ? 'خامات الجدران' : 'Wall Materials',
                    items: locale === 'ar' 
                      ? ['ستانلس ستيل مرآة', 'ستانلس ستيل مصقول', 'خشب طبيعي', 'ألواح HPL', 'زجاج مقسى']
                      : ['Mirror Stainless Steel', 'Brushed Stainless', 'Natural Wood', 'HPL Panels', 'Tempered Glass'],
                    color: 'orange'
                  },
                  {
                    icon: Cog,
                    title: locale === 'ar' ? 'أنواع الأرضيات' : 'Flooring Types',
                    items: locale === 'ar'
                      ? ['جرانيت طبيعي', 'رخام', 'PVC مضاد للانزلاق', 'سيراميك', 'موكيت']
                      : ['Natural Granite', 'Marble', 'Anti-slip PVC', 'Ceramic', 'Carpet'],
                    color: 'blue'
                  },
                  {
                    icon: Sparkles,
                    title: locale === 'ar' ? 'الإضاءة والتحكم' : 'Lighting & Controls',
                    items: locale === 'ar'
                      ? ['إضاءة LED موفرة', 'أزرار لمس', 'شاشة LCD', 'مرآة مضيئة', 'سماعات داخلية']
                      : ['Energy-saving LED', 'Touch Buttons', 'LCD Display', 'Illuminated Mirror', 'Internal Speakers'],
                    color: 'purple'
                  }
                ].map((option, idx) => (
                  <motion.div
                    key={idx}
                    initial={{ opacity: 0, y: 20 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    transition={{ delay: idx * 0.1 }}
                    viewport={{ once: true }}
                    className="bg-white dark:bg-slate-800 rounded-2xl p-6 border border-slate-200 dark:border-slate-700 hover:shadow-xl transition-shadow"
                  >
                    <div className={`w-12 h-12 rounded-xl ${
                      idx === 0 ? 'bg-orange-500' : 
                      idx === 1 ? 'bg-blue-500' : 
                      'bg-green-500'
                    } flex items-center justify-center mb-4`}>
                      <option.icon className="w-6 h-6 text-white" />
                    </div>
                    <h4 className="text-lg font-bold text-slate-900 dark:text-white mb-4">{option.title}</h4>
                    <ul className="space-y-2">
                      {option.items.map((item, i) => (
                        <li key={i} className={`flex items-center gap-2 text-sm text-slate-600 dark:text-slate-400 ${isRTL ? 'flex-row-reverse' : ''}`}>
                          <Check className="w-4 h-4 text-green-500 flex-shrink-0" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </motion.div>
                ))}
              </div>

              {/* Popular Brands */}
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                className="mt-12 text-center"
              >
                <p className="text-sm text-slate-500 dark:text-slate-400 mb-4">
                  {locale === 'ar' ? 'متوافق مع جميع الماركات العالمية:' : 'Compatible with all major brands:'}
                </p>
                <div className={`flex flex-wrap justify-center gap-6 text-slate-400 dark:text-slate-600 ${isRTL ? 'flex-row-reverse' : ''}`}>
                  {['OTIS', 'Schindler', 'KONE', 'Mitsubishi', 'ThyssenKrupp', 'Fujitec'].map((brand, idx) => (
                    <span key={idx} className="font-semibold text-sm">{brand}</span>
                  ))}
                </div>
              </motion.div>
            </motion.div>
          </div>
        </section>

        {/* --- 5. BENEFITS GRID --- */}
        <section className="py-12 max-w-6xl mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="text-center mb-12 space-y-4"
          >
            <Badge className="bg-blue-50 text-blue-700 dark:bg-blue-900/20 dark:text-blue-300 border-0">
              {locale === 'ar' ? 'المزايا' : 'Benefits'}
            </Badge>
            <h2 className="text-3xl md:text-4xl font-bold text-slate-900 dark:text-white">
              {t.howItWorks.whyChoose}
            </h2>
            <p className="text-base text-slate-600 dark:text-slate-400 max-w-2xl mx-auto">
              {locale === 'ar' ? 'اكتشف لماذا يختارنا آلاف العملاء لتوريد قطع الغيار' : 'Discover why thousands choose us for spare parts sourcing'}
            </p>
          </motion.div>
          
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            {benefits.map((benefit, index) => {
              return (
                <motion.div
                  key={index}
                  initial={{ opacity: 0, y: 30 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.1, duration: 0.5 }}
                  viewport={{ once: true }}
                >
                  <Card className="group h-full border-2 hover:shadow-xl hover:-translate-y-1 transition-all duration-300">
                    <CardContent className="p-6 space-y-4">
                      <div className={`w-12 h-12 rounded-xl ${
                        index === 0 ? 'bg-blue-500' : 
                        index === 1 ? 'bg-orange-500' : 
                        index === 2 ? 'bg-green-500' : 
                        'bg-blue-500'
                      } flex items-center justify-center`}>
                        <benefit.icon className="h-6 w-6 text-white" />
                      </div>
                      <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                        {benefit.title}
                      </h3>
                      <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                        {benefit.description}
                      </p>
                    </CardContent>
                  </Card>
                </motion.div>
              );
            })}
          </div>
        </section>

        {/* --- SEO SEPARATOR 4: Platform Benefits Details --- */}
        <section className="py-16">
          <div className="max-w-6xl mx-auto">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
            >
              <div className="text-center mb-12">
                <Badge className="bg-blue-50 text-blue-700 dark:bg-blue-900/20 dark:text-blue-300 border-0 mb-4">
                  {locale === 'ar' ? 'لماذا نحن' : 'Why Us'}
                </Badge>
                <h3 className="text-2xl md:text-3xl font-bold text-slate-900 dark:text-white mb-4 leading-tight">
                  {locale === 'ar'
                    ? 'منصة متكاملة لتوريد قطع غيار المصاعد'
                    : 'Complete Platform for Elevator Spare Parts Supply'}
                </h3>
                <p className="text-base text-slate-600 dark:text-slate-400 max-w-3xl mx-auto leading-relaxed">
                  {locale === 'ar'
                    ? 'نربط بين العملاء والموردين المعتمدين لتوفير أفضل خدمة في مجال صيانة وتركيب المصاعد والأسانسيرات في مصر. جودة مضمونة، أسعار تنافسية، وخدمة عملاء متميزة.'
                    : 'We connect customers with certified suppliers to provide the best service in elevator maintenance and installation in Egypt. Guaranteed quality, competitive prices, and excellent customer service.'}
                </p>
              </div>

              {/* Service Categories */}
              <div className="grid md:grid-cols-2 gap-8">
                {/* Maintenance Services */}
                <motion.div
                  initial={{ opacity: 0, x: isRTL ? 20 : -20 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true }}
                  className="bg-white dark:bg-slate-800 rounded-2xl p-8 border border-slate-200 dark:border-slate-700 hover:shadow-xl transition-shadow"
                >
                  <div className="space-y-4">
                    <div className={`flex items-center gap-3 ${isRTL ? 'flex-row-reverse' : ''}`}>
                      <div className="w-12 h-12 rounded-xl bg-blue-500 flex items-center justify-center">
                        <Shield className="w-6 h-6 text-white" />
                      </div>
                      <h4 className="text-xl font-bold text-slate-900 dark:text-white">
                        {locale === 'ar' ? 'خدمات الصيانة' : 'Maintenance Services'}
                      </h4>
                    </div>
                    <ul className="space-y-3">
                      {[
                        locale === 'ar' ? 'صيانة دورية للمصاعد' : 'Periodic elevator maintenance',
                        locale === 'ar' ? 'فحص أنظمة السلامة' : 'Safety system inspection',
                        locale === 'ar' ? 'تغيير الكابلات والحبال' : 'Cable and rope replacement',
                        locale === 'ar' ? 'صيانة المحركات' : 'Motor maintenance',
                        locale === 'ar' ? 'تحديث لوحات التحكم' : 'Control panel updates'
                      ].map((item, idx) => (
                        <li key={idx} className={`flex items-center gap-2 text-slate-600 dark:text-slate-400 ${isRTL ? 'flex-row-reverse' : ''}`}>
                          <Check className="w-4 h-4 text-green-500 flex-shrink-0" />
                          <span className="text-sm">{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </motion.div>

                {/* Supported Brands */}
                <motion.div
                  initial={{ opacity: 0, x: isRTL ? -20 : 20 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true }}
                  className="bg-white dark:bg-slate-800 rounded-2xl p-8 border border-slate-200 dark:border-slate-700 hover:shadow-xl transition-shadow"
                >
                  <div className="space-y-4">
                    <div className={`flex items-center gap-3 ${isRTL ? 'flex-row-reverse' : ''}`}>
                      <div className="w-12 h-12 rounded-xl bg-orange-500 flex items-center justify-center">
                        <Package className="w-6 h-6 text-white" />
                      </div>
                      <h4 className="text-xl font-bold text-slate-900 dark:text-white">
                        {locale === 'ar' ? 'الماركات المدعومة' : 'Supported Brands'}
                      </h4>
                    </div>
                    <p className="text-sm text-slate-600 dark:text-slate-400">
                      {locale === 'ar'
                        ? 'نوفر قطع غيار أصلية ومتوافقة لجميع الماركات العالمية:'
                        : 'We supply original and compatible spare parts for all major brands:'}
                    </p>
                    <div className="grid grid-cols-2 gap-3">
                      {[
                        'OTIS',
                        'Schindler',
                        'KONE',
                        'Mitsubishi',
                        'ThyssenKrupp',
                        'Fujitec',
                        'Sigma',
                        'Hyundai'
                      ].map((brand, idx) => (
                        <div
                          key={idx}
                          className="flex items-center justify-center p-3 bg-slate-50 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-700"
                        >
                          <span className="text-sm font-semibold text-slate-700 dark:text-slate-300">{brand}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </motion.div>
              </div>
            </motion.div>
          </div>
        </section>

        {/* --- 6. FINAL CTA --- */}
        <section className="relative rounded-2xl overflow-hidden bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 max-w-6xl mx-auto">
          <div className="relative z-10 text-center py-20 px-6">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              className="max-w-4xl mx-auto space-y-8"
            >
              {/* Icon Group */}
              <div className="flex justify-center gap-4 mb-6">
                {[ShoppingCart, FileText, Sparkles].map((Icon, idx) => (
                  <motion.div
                    key={idx}
                    initial={{ opacity: 0, scale: 0 }}
                    whileInView={{ opacity: 1, scale: 1 }}
                    transition={{ delay: idx * 0.1 }}
                    viewport={{ once: true }}
                    className={`w-14 h-14 rounded-xl ${
                      idx === 0 ? 'bg-blue-500' : 
                      idx === 1 ? 'bg-green-500' : 
                      'bg-orange-500'
                    } flex items-center justify-center`}
                  >
                    <Icon className="w-7 h-7 text-white" />
                  </motion.div>
                ))}
              </div>
              
              <h2 className="text-3xl md:text-4xl lg:text-5xl font-bold text-slate-900 dark:text-white leading-tight">
                {t.howItWorks.readyTitle}
              </h2>
              <p className="text-lg text-slate-600 dark:text-slate-300 max-w-2xl mx-auto leading-relaxed">
                {t.howItWorks.readyDescription}
              </p>
              
              <div className="flex flex-col sm:flex-row gap-4 justify-center pt-6">
                <Button size="lg" className="h-12 px-10" asChild>
                  <Link href="/projects/new" className={isRTL ? 'flex-row-reverse' : ''}>
                    <FileText className={`w-5 h-5 ${isRTL ? 'mr-0 ml-2' : 'mr-2'}`} />
                    {t.howItWorks.createProject}
                  </Link>
                </Button>
                <Button size="lg" variant="outline" className="h-12 px-10" asChild>
                  <Link href="/items" className={isRTL ? 'flex-row-reverse' : ''}>
                    <ShoppingCart className={`w-5 h-5 ${isRTL ? 'mr-0 ml-2' : 'mr-2'}`} />
                    {t.howItWorks.startShopping}
                  </Link>
                </Button>
              </div>
              
              {/* Trust Indicators */}
              <div className="flex flex-wrap justify-center gap-8 pt-12 text-slate-600 dark:text-slate-400">
                {[
                  { icon: Users, text: locale === 'ar' ? '250+ مورد' : '250+ Suppliers' },
                  { icon: Package, text: locale === 'ar' ? '12k+ منتج' : '12k+ Products' },
                  { icon: Shield, text: locale === 'ar' ? 'موثوق 100%' : '100% Trusted' },
                ].map((item, idx) => (
                  <div key={idx} className={`flex items-center gap-2 ${isRTL ? 'flex-row-reverse' : ''}`}>
                    <item.icon className="w-5 h-5" />
                    <span className="text-sm font-medium">{item.text}</span>
                  </div>
                ))}
              </div>
            </motion.div>
          </div>
        </section>

      </div>
    </div>
  );
}