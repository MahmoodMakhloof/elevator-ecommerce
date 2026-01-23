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
  Palette,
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
  Target,
  Award,
  Cpu,
} from "lucide-react";

export default function HowItWorksPage() {
  const { t } = useI18n();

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

  const faqs = [
    {
      question: t.howItWorks.faq1.question,
      answer: t.howItWorks.faq1.answer,
    },
    {
      question: t.howItWorks.faq2.question,
      answer: t.howItWorks.faq2.answer,
    },
    {
      question: t.howItWorks.faq3.question,
      answer: t.howItWorks.faq3.answer,
    },
    {
      question: t.howItWorks.faq4.question,
      answer: t.howItWorks.faq4.answer,
    },
    {
      question: t.howItWorks.faq5.question,
      answer: t.howItWorks.faq5.answer,
    },
    {
      question: t.howItWorks.faq6.question,
      answer: t.howItWorks.faq6.answer,
    },
  ];

  return (
    <div className="space-y-24 pb-16">
      {/* Hero Section - Improved */}
      <motion.section
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-blue-600 via-indigo-600 to-purple-700 p-12 md:p-20 text-white"
      >
        <div className="absolute inset-0 bg-[url('data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNjAiIGhlaWdodD0iNjAiIHZpZXdCb3g9IjAgMCA2MCA2MCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48ZyBmaWxsPSJub25lIiBmaWxsLXJ1bGU9ImV2ZW5vZGQiPjxnIGZpbGw9IiNmZmYiIGZpbGwtb3BhY2l0eT0iMC4xIj48cGF0aCBkPSJNMzYgMzRjMC0yLjIxLTEuNzktNC00LTRzLTQgMS43OS00IDQgMS43OSA0IDQgNCA0LTEuNzkgNC00em0wLTEwYzAtMi4yMS0xLjc5LTQtNC00cy00IDEuNzktNCA0IDEuNzkgNCA0IDQgNC0xLjc5IDQtNHptMC0xMGMwLTIuMjEtMS43OS00LTQtNHMtNCAxLjc5LTQgNCAxLjc5IDQgNCA0IDQtMS43OSA0LTR6Ii8+PC9nPjwvZz48L3N2Zz4=')] opacity-20" />
        <div className="relative text-center max-w-4xl mx-auto space-y-6">
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ delay: 0.2, type: "spring" }}
          >
            <Badge className="bg-white/20 text-white border-white/30 backdrop-blur-sm text-base px-6 py-2 mb-4">
              ✨ {t.howItWorks.badge}
            </Badge>
          </motion.div>
          <h1 className="text-4xl font-bold tracking-tight sm:text-5xl md:text-6xl drop-shadow-lg">
            {t.howItWorks.title}
          </h1>
          <p className="text-xl opacity-90 max-w-2xl mx-auto leading-relaxed">
            {t.howItWorks.description}
          </p>
          
          {/* Quick Action Buttons */}
          <div className="flex flex-col sm:flex-row gap-4 justify-center pt-6">
            <Button 
              size="lg" 
              className="bg-white text-blue-600 hover:bg-blue-50 shadow-xl font-semibold h-14 px-8" 
              asChild
            >
              <Link href="/items">
                <ShoppingCart className="h-5 w-5 ltr:mr-2 rtl:ml-2" />
                {t.howItWorks.startShopping}
              </Link>
            </Button>
            <Button 
              size="lg" 
              variant="outline"
              className="bg-white/10 hover:bg-white/20 border-2 border-white/30 text-white backdrop-blur-sm font-semibold h-14 px-8" 
              asChild
            >
              <Link href="/projects/new">
                <FileText className="h-5 w-5 ltr:mr-2 rtl:ml-2" />
                {t.howItWorks.createProject}
              </Link>
            </Button>
          </div>
        </div>
      </motion.section>

      {/* Option 1: Regular Shopping */}
      <motion.section
        initial={{ opacity: 0, y: 50 }}
        whileInView={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6 }}
        viewport={{ once: true }}
        className="relative"
      >
        <div className="grid lg:grid-cols-2 gap-12 items-center">
          {/* Visual Side */}
          <motion.div
            initial={{ opacity: 0, x: -50 }}
            whileInView={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.6, delay: 0.2 }}
            viewport={{ once: true }}
            className="relative order-2 lg:order-1"
          >
            <div className="relative rounded-3xl bg-gradient-to-br from-blue-500 to-cyan-500 p-12 aspect-square flex items-center justify-center overflow-hidden">
              <div className="absolute inset-0 bg-[url('data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNDAiIGhlaWdodD0iNDAiIHZpZXdCb3g9IjAgMCA0MCA0MCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48ZyBmaWxsPSJub25lIiBmaWxsLXJ1bGU9ImV2ZW5vZGQiPjxnIGZpbGw9IiNmZmYiIGZpbGwtb3BhY2l0eT0iMC4wNSI+PHBhdGggZD0iTTAgMGg0MHY0MEgweiIvPjwvZz48L2c+PC9zdmc+')] opacity-50" />
              
              {/* Floating Icons */}
              <motion.div
                animate={{ y: [0, -20, 0] }}
                transition={{ duration: 3, repeat: Infinity }}
                className="absolute top-8 left-8 w-16 h-16 bg-white/20 backdrop-blur-md rounded-2xl flex items-center justify-center"
              >
                <Package className="h-8 w-8 text-white" />
              </motion.div>
              
              <motion.div
                animate={{ y: [0, 20, 0] }}
                transition={{ duration: 3, repeat: Infinity, delay: 0.5 }}
                className="absolute bottom-8 right-8 w-16 h-16 bg-white/20 backdrop-blur-md rounded-2xl flex items-center justify-center"
              >
                <Sparkles className="h-8 w-8 text-white" />
              </motion.div>

              {/* Main Icon */}
              <div className="relative w-40 h-40 bg-white rounded-3xl shadow-2xl flex items-center justify-center transform rotate-6 hover:rotate-0 transition-transform duration-300">
                <ShoppingCart className="h-20 w-20 text-blue-500" />
              </div>
            </div>
          </motion.div>

          {/* Content Side */}
          <div className="order-1 lg:order-2 space-y-6">
            <Badge className="bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300 border-blue-200 dark:border-blue-800 text-sm px-4 py-1">
              {t.howItWorks.option1.whenToUse}
            </Badge>
            
            <h2 className="text-3xl md:text-4xl font-bold">
              {t.howItWorks.option1.title}
            </h2>
            
            <p className="text-lg text-muted-foreground leading-relaxed">
              {t.howItWorks.option1.description}
            </p>

            <div className="space-y-4 pt-4">
              {[
                { step: t.howItWorks.option1.step1, icon: Package },
                { step: t.howItWorks.option1.step2, icon: ShoppingCart },
                { step: t.howItWorks.option1.step3, icon: CheckCircle2 },
                { step: t.howItWorks.option1.step4, icon: Sparkles },
              ].map((item, i) => (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, x: -20 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.1 }}
                  viewport={{ once: true }}
                  className="flex items-center gap-4 p-4 rounded-xl bg-gradient-to-r from-blue-50 to-cyan-50 dark:from-blue-950/20 dark:to-cyan-950/20 border border-blue-100 dark:border-blue-900/30"
                >
                  <div className="flex-shrink-0 w-10 h-10 rounded-lg bg-gradient-to-br from-blue-500 to-cyan-500 flex items-center justify-center text-white font-bold shadow-lg">
                    {i + 1}
                  </div>
                  <span className="font-medium">{item.step}</span>
                </motion.div>
              ))}
            </div>

            <Button size="lg" className="bg-gradient-to-r from-blue-500 to-cyan-500 hover:from-blue-600 hover:to-cyan-600 text-white shadow-lg" asChild>
              <Link href="/items">
                {t.howItWorks.startShopping}
                <ArrowRight className="h-5 w-5 ltr:ml-2 rtl:mr-2" />
              </Link>
            </Button>
          </div>
        </div>
      </motion.section>

      {/* Option 2: Project-Based with AUTO BOM - EXPANDED HERO SECTION */}
      <motion.section
        initial={{ opacity: 0, y: 50 }}
        whileInView={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6 }}
        viewport={{ once: true }}
        className="relative"
      >
        {/* Main Title */}
        <div className="text-center mb-12">
          <Badge className="bg-purple-100 text-purple-700 dark:bg-purple-900 dark:text-purple-300 border-purple-200 dark:border-purple-800 text-base px-6 py-2 mb-4">
            ⭐ {t.howItWorks.option2.whenToUse}
          </Badge>
          <h2 className="text-4xl md:text-5xl font-bold mb-6">
            {t.howItWorks.option2.title}
          </h2>
          <p className="text-xl text-muted-foreground max-w-3xl mx-auto leading-relaxed">
            {t.howItWorks.option2.description}
          </p>
        </div>

        {/* AUTO BOM Feature - Large Highlight Card */}
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          whileInView={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.2 }}
          viewport={{ once: true }}
          className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-purple-500 via-indigo-600 to-purple-700 p-10 md:p-16 text-white mb-16"
        >
          <div className="absolute inset-0 bg-[url('data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNjAiIGhlaWdodD0iNjAiIHZpZXdCb3g9IjAgMCA2MCA2MCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48ZyBmaWxsPSJub25lIiBmaWxsLXJ1bGU9ImV2ZW5vZGQiPjxnIGZpbGw9IiNmZmYiIGZpbGwtb3BhY2l0eT0iMC4wNSI+PHBhdGggZD0iTTM2IDM0YzAtMi4yMS0xLjc5LTQtNC00cy00IDEuNzktNCA0IDEuNzkgNCA0IDQgNC0xLjc5IDQtNHptMC0xMGMwLTIuMjEtMS43OS00LTQtNHMtNCAxLjc5LTQgNCAxLjc5IDQgNCA0IDQtMS43OSA0LTR6bTAtMTBjMC0yLjIxLTEuNzktNC00LTRzLTQgMS43OS00IDQgMS43OSA0IDQgNCA0LTEuNzkgNC00eiIvPjwvZz48L2c+PC9zdmc+')] opacity-20" />
          
          {/* Floating AI Elements */}
          <motion.div
            animate={{ y: [0, -10, 0], rotate: [0, 5, 0] }}
            transition={{ duration: 3, repeat: Infinity }}
            className="absolute top-10 right-10 w-20 h-20 bg-white/10 backdrop-blur-sm rounded-2xl flex items-center justify-center"
          >
            <Cpu className="h-10 w-10 text-white" />
          </motion.div>
          
          <motion.div
            animate={{ y: [0, 10, 0], rotate: [0, -5, 0] }}
            transition={{ duration: 3, repeat: Infinity, delay: 0.5 }}
            className="absolute bottom-10 left-10 w-16 h-16 bg-white/10 backdrop-blur-sm rounded-2xl flex items-center justify-center"
          >
            <Zap className="h-8 w-8 text-yellow-300" />
          </motion.div>

          <div className="relative max-w-4xl mx-auto text-center space-y-6">
            <div className="inline-flex items-center justify-center w-20 h-20 rounded-2xl bg-white/20 backdrop-blur-md mb-6">
              <Cpu className="h-10 w-10 text-white" />
            </div>
            
            <h3 className="text-3xl md:text-4xl font-bold flex items-center justify-center gap-3">
              <Zap className="h-8 w-8 text-yellow-300" />
              {t.howItWorks.option2.autoBom}
            </h3>
            
            <p className="text-xl text-white/90 leading-relaxed max-w-2xl mx-auto">
              {t.howItWorks.option2.autoBomDesc}
            </p>

            <div className="flex flex-wrap gap-4 justify-center pt-6">
              <Badge className="bg-white/20 text-white border-white/30 backdrop-blur-sm text-base px-6 py-2">
                <Sparkles className="h-4 w-4 ltr:mr-2 rtl:ml-2" />
                توفير الوقت
              </Badge>
              <Badge className="bg-white/20 text-white border-white/30 backdrop-blur-sm text-base px-6 py-2">
                <Target className="h-4 w-4 ltr:mr-2 rtl:ml-2" />
                دقة عالية
              </Badge>
              <Badge className="bg-white/20 text-white border-white/30 backdrop-blur-sm text-base px-6 py-2">
                <Zap className="h-4 w-4 ltr:mr-2 rtl:ml-2" />
                سرعة فائقة
              </Badge>
            </div>
          </div>
        </motion.div>

        {/* Detailed Steps - Full Container Width */}
        <div className="space-y-6">
          <h3 className="text-2xl md:text-3xl font-bold text-center mb-8">
            كيف يعمل النظام؟
          </h3>

          <div className="grid gap-4">
            {[
              { 
                step: t.howItWorks.option2.step1, 
                icon: FileText,
                desc: 'أدخل تفاصيل المشروع مثل نوع المصعد، الحمولة، عدد الطوابق، والمواصفات الخاصة',
                color: 'from-blue-500 to-blue-600'
              },
              { 
                step: t.howItWorks.option2.step2, 
                icon: Cpu, 
                highlight: true,
                desc: 'نظامنا الذكي يحلل المواصفات ويولد قائمة المواد (BOM) الكاملة تلقائياً بدقة عالية',
                color: 'from-purple-600 to-indigo-600'
              },
              { 
                step: t.howItWorks.option2.step3, 
                icon: Users,
                desc: 'يتم إرسال المشروع لجميع الموردين المعتمدين، وكل مورد يقدم عرض السعر الخاص به',
                color: 'from-indigo-500 to-purple-500'
              },
              { 
                step: t.howItWorks.option2.step4, 
                icon: Target,
                desc: 'قارن العروض بسهولة - السعر، وقت التسليم، تقييمات الموردين، وكل التفاصيل في مكان واحد',
                color: 'from-purple-500 to-indigo-500'
              },
              { 
                step: t.howItWorks.option2.step5, 
                icon: CheckCircle2,
                desc: 'اختر العرض الأفضل، أكد الطلب، وتتبع التنفيذ خطوة بخطوة حتى التسليم',
                color: 'from-indigo-500 to-blue-500'
              },
            ].map((item, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, x: -30 }}
                whileInView={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.1 }}
                viewport={{ once: true }}
                className="relative"
              >
                <div className={`flex items-center gap-4 p-5 rounded-xl border-2 transition-all hover:shadow-lg ${
                  item.highlight 
                    ? 'border-purple-400 dark:border-purple-600 bg-gradient-to-r from-purple-50 to-indigo-50 dark:from-purple-950/40 dark:to-indigo-950/40' 
                    : 'border-gray-200 dark:border-gray-800 hover:border-indigo-300 dark:hover:border-indigo-700'
                }`}>
                  {/* Step Number */}
                  <div className={`flex-shrink-0 w-14 h-14 rounded-xl bg-gradient-to-br ${item.color} flex items-center justify-center text-white font-bold text-xl shadow-lg ${
                    item.highlight ? 'ring-4 ring-purple-200 dark:ring-purple-800' : ''
                  }`}>
                    {i + 1}
                  </div>

                  {/* Icon */}
                  <div className={`flex-shrink-0 w-12 h-12 rounded-lg bg-gradient-to-br ${item.color} opacity-10 flex items-center justify-center`}>
                    <item.icon className={`h-6 w-6 ${item.highlight ? 'text-purple-600 dark:text-purple-400' : 'text-indigo-600 dark:text-indigo-400'}`} />
                  </div>

                  {/* Content */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <h4 className={`text-base md:text-lg font-bold ${
                        item.highlight ? 'text-purple-900 dark:text-purple-100' : ''
                      }`}>
                        {item.step}
                      </h4>
                      {item.highlight && (
                        <Badge className="bg-gradient-to-r from-purple-600 to-indigo-600 text-white border-0 text-xs px-2 py-0.5">
                          <Zap className="h-3 w-3 ltr:mr-1 rtl:ml-1" />
                          AI
                        </Badge>
                      )}
                    </div>
                    <p className="text-sm text-muted-foreground leading-relaxed">
                      {item.desc}
                    </p>
                  </div>

                  {/* Arrow */}
                  {i < 4 && (
                    <div className="hidden lg:block flex-shrink-0">
                      <ArrowRight className="h-6 w-6 text-indigo-300 dark:text-indigo-700" />
                    </div>
                  )}
                </div>

                {/* Mobile Arrow */}
                {i < 4 && (
                  <div className="lg:hidden flex justify-center py-2">
                    <ArrowRight className="h-6 w-6 text-indigo-300 dark:text-indigo-700 rotate-90" />
                  </div>
                )}
              </motion.div>
            ))}
          </div>
        </div>

        {/* CTA Button */}
        <div className="text-center mt-16">
          <Button size="lg" className="bg-gradient-to-r from-purple-500 to-indigo-600 hover:from-purple-600 hover:to-indigo-700 text-white shadow-2xl h-16 px-12 text-lg font-semibold" asChild>
            <Link href="/projects/new">
              <Sparkles className="h-6 w-6 ltr:mr-2 rtl:ml-2" />
              {t.howItWorks.createProject}
              <ArrowRight className="h-6 w-6 ltr:ml-2 rtl:mr-2" />
            </Link>
          </Button>
        </div>
      </motion.section>

      {/* Option 3: Cabin Designer */}
      <motion.section
        initial={{ opacity: 0, y: 50 }}
        whileInView={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6 }}
        viewport={{ once: true }}
        className="relative"
      >
        <div className="grid lg:grid-cols-2 gap-12 items-center">
          {/* Visual Side */}
          <motion.div
            initial={{ opacity: 0, x: -50 }}
            whileInView={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.6, delay: 0.2 }}
            viewport={{ once: true }}
            className="relative order-2 lg:order-1"
          >
            <div className="relative rounded-3xl bg-gradient-to-br from-orange-500 via-amber-500 to-yellow-500 p-12 aspect-square flex items-center justify-center overflow-hidden">
              <div className="absolute inset-0 bg-[url('data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNDAiIGhlaWdodD0iNDAiIHZpZXdCb3g9IjAgMCA0MCA0MCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48ZyBmaWxsPSJub25lIiBmaWxsLXJ1bGU9ImV2ZW5vZGQiPjxnIGZpbGw9IiNmZmYiIGZpbGwtb3BhY2l0eT0iMC4wNSI+PHBhdGggZD0iTTAgMGg0MHY0MEgweiIvPjwvZz48L2c+PC9zdmc+')] opacity-50" />
              
              {/* Color Palette Animation */}
              <motion.div
                animate={{ rotate: [0, 360] }}
                transition={{ duration: 15, repeat: Infinity, ease: "linear" }}
                className="absolute inset-0"
              >
                {[0, 72, 144, 216, 288].map((angle, i) => (
                  <motion.div
                    key={i}
                    animate={{ scale: [1, 1.2, 1] }}
                    transition={{ duration: 2, repeat: Infinity, delay: i * 0.2 }}
                    className="absolute w-12 h-12 rounded-full bg-white/30 backdrop-blur-sm"
                    style={{
                      top: '50%',
                      left: '50%',
                      transform: `translate(-50%, -50%) rotate(${angle}deg) translateY(-80px)`,
                    }}
                  />
                ))}
              </motion.div>

              {/* Main Icon */}
              <div className="relative w-40 h-40 bg-white rounded-3xl shadow-2xl flex items-center justify-center transform rotate-12 hover:rotate-0 transition-transform duration-300">
                <Palette className="h-20 w-20 text-orange-500" />
              </div>
            </div>
          </motion.div>

          {/* Content Side */}
          <div className="order-1 lg:order-2 space-y-6">
            <Badge className="bg-orange-100 text-orange-700 dark:bg-orange-900 dark:text-orange-300 border-orange-200 dark:border-orange-800 text-sm px-4 py-1">
              {t.howItWorks.option3.whenToUse}
            </Badge>
            
            <h2 className="text-3xl md:text-4xl font-bold">
              {t.howItWorks.option3.title}
            </h2>
            
            <p className="text-lg text-muted-foreground leading-relaxed">
              {t.howItWorks.option3.description}
            </p>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 pt-4">
              {[
                { step: t.howItWorks.option3.step1, icon: Package },
                { step: t.howItWorks.option3.step2, icon: Target },
                { step: t.howItWorks.option3.step3, icon: Palette },
                { step: t.howItWorks.option3.step4, icon: Sparkles },
                { step: t.howItWorks.option3.step5, icon: Award },
              ].map((item, i) => (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, scale: 0.8 }}
                  whileInView={{ opacity: 1, scale: 1 }}
                  transition={{ delay: i * 0.1 }}
                  viewport={{ once: true }}
                  className="relative group"
                >
                  <div className="p-4 rounded-2xl bg-gradient-to-br from-orange-50 to-amber-50 dark:from-orange-950/20 dark:to-amber-950/20 border border-orange-100 dark:border-orange-900/30 text-center space-y-3 hover:shadow-lg transition-shadow">
                    <div className="w-12 h-12 mx-auto rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 flex items-center justify-center text-white font-bold shadow-lg group-hover:scale-110 transition-transform">
                      {i + 1}
                    </div>
                    <p className="text-xs font-medium leading-tight">{item.step}</p>
                  </div>
                </motion.div>
              ))}
            </div>

            <Button size="lg" className="bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white shadow-lg" asChild>
              <Link href="/projects/new">
                {t.howItWorks.designCabin}
                <ArrowRight className="h-5 w-5 ltr:ml-2 rtl:mr-2" />
              </Link>
            </Button>
          </div>
        </div>
      </motion.section>

      {/* Benefits Section */}
      <section className="space-y-12">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="text-center"
        >
          <Badge variant="outline" className="mb-4 text-base px-6 py-2">
            ⭐ {t.howItWorks.whyChoose}
          </Badge>
          <h2 className="text-3xl md:text-4xl font-bold">
            {t.howItWorks.whyChoose}
          </h2>
        </motion.div>

        <div className="grid gap-8 md:grid-cols-2 lg:grid-cols-4">
          {benefits.map((benefit, index) => {
            const Icon = benefit.icon;
            const gradients = [
              'from-blue-500 to-cyan-500',
              'from-purple-500 to-indigo-600',
              'from-orange-500 to-amber-500',
              'from-green-500 to-emerald-500',
            ];
            
            return (
              <motion.div
                key={benefit.title}
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.15 }}
                viewport={{ once: true }}
              >
                <Card className="h-full border-2 hover:shadow-2xl transition-all hover:-translate-y-2 group">
                  <CardContent className="p-8 text-center space-y-4">
                    <div className={`inline-flex items-center justify-center w-20 h-20 rounded-2xl bg-gradient-to-br ${gradients[index]} shadow-lg group-hover:scale-110 transition-transform`}>
                      <Icon className="h-10 w-10 text-white" />
                    </div>
                    <h3 className="text-xl font-bold">{benefit.title}</h3>
                    <p className="text-muted-foreground leading-relaxed">
                      {benefit.description}
                    </p>
                  </CardContent>
                </Card>
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* FAQs with Contact Merged */}
      <section className="space-y-12">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="text-center"
        >
          <Badge variant="outline" className="mb-4 text-base px-6 py-2">
            💬 {t.howItWorks.faqTitle}
          </Badge>
          <h2 className="text-3xl md:text-4xl font-bold mb-4">
            {t.howItWorks.faqTitle}
          </h2>
          <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
            {t.howItWorks.faqDescription}
          </p>
        </motion.div>

        <div className="grid gap-6 md:grid-cols-2">
          {faqs.map((faq, index) => (
            <motion.div
              key={index}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.05 }}
              viewport={{ once: true }}
            >
              <Card className="h-full hover:shadow-xl transition-all hover:-translate-y-1 border-2 group">
                <CardContent className="p-6">
                  <div className="flex items-start gap-4 mb-4">
                    <div className="flex-shrink-0 w-12 h-12 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center group-hover:scale-110 transition-transform">
                      <MessageSquare className="h-6 w-6 text-white" />
                    </div>
                    <h3 className="text-lg font-bold leading-tight pt-2">
                      {faq.question}
                    </h3>
                  </div>
                  <p className="text-muted-foreground leading-relaxed ltr:pl-16 rtl:pr-16">
                    {faq.answer}
                  </p>
                </CardContent>
              </Card>
            </motion.div>
          ))}
        </div>

        {/* Contact Support Removed - Merged into Final CTA */}
      </section>

      {/* Final CTA - Merged with Contact */}
      <motion.section
        initial={{ opacity: 0, scale: 0.95 }}
        whileInView={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.5 }}
        viewport={{ once: true }}
        className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-blue-600 via-indigo-600 to-purple-700 p-12 md:p-20 text-center text-white"
      >
        <div className="absolute inset-0 bg-[url('data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNjAiIGhlaWdodD0iNjAiIHZpZXdCb3g9IjAgMCA2MCA2MCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48ZyBmaWxsPSJub25lIiBmaWxsLXJ1bGU9ImV2ZW5vZGQiPjxnIGZpbGw9IiNmZmYiIGZpbGwtb3BhY2l0eT0iMC4xIj48cGF0aCBkPSJNMzYgMzRjMC0yLjIxLTEuNzktNC00LTRzLTQgMS43OS00IDQgMS43OSA0IDQgNCA0LTEuNzkgNC00em0wLTEwYzAtMi4yMS0xLjc5LTQtNC00cy00IDEuNzktNCA0IDEuNzkgNCA0IDQgNC0xLjc5IDQtNHptMC0xMGMwLTIuMjEtMS43OS00LTQtNHMtNCAxLjc5LTQgNCAxLjc5IDQgNCA0IDQtMS43OSA0LTR6Ii8+PC9nPjwvZz48L3N2Zz4=')] opacity-20" />
        
        {/* Floating Elements */}
        <motion.div
          animate={{ y: [0, -20, 0], rotate: [0, 5, 0] }}
          transition={{ duration: 4, repeat: Infinity }}
          className="absolute top-10 left-10 w-20 h-20 bg-white/10 backdrop-blur-sm rounded-2xl"
        />
        <motion.div
          animate={{ y: [0, 20, 0], rotate: [0, -5, 0] }}
          transition={{ duration: 4, repeat: Infinity, delay: 0.5 }}
          className="absolute bottom-10 right-10 w-24 h-24 bg-white/10 backdrop-blur-sm rounded-2xl"
        />
        
        <div className="relative max-w-3xl mx-auto space-y-8">
          <motion.div
            initial={{ scale: 0 }}
            whileInView={{ scale: 1 }}
            transition={{ type: "spring", delay: 0.2 }}
            viewport={{ once: true }}
          >
            <Sparkles className="h-16 w-16 mx-auto mb-6 text-white" />
          </motion.div>
          
          <h2 className="text-3xl md:text-5xl font-bold drop-shadow-lg">
            {t.howItWorks.readyTitle}
          </h2>
          <p className="text-xl opacity-90 leading-relaxed">
            {t.howItWorks.readyDescription}
          </p>
          
          <div className="flex flex-col sm:flex-row gap-4 justify-center pt-4">
            <Button 
              size="lg" 
              className="text-base h-14 px-10 bg-white text-blue-600 hover:bg-gray-100 shadow-xl font-semibold" 
              asChild
            >
              <Link href="/items">
                <ShoppingCart className="h-6 w-6 ltr:mr-2 rtl:ml-2" />
                {t.howItWorks.startShopping}
              </Link>
            </Button>
            <Button 
              size="lg" 
              className="text-base h-14 px-10 bg-white/10 hover:bg-white/20 border-2 border-white/30 text-white backdrop-blur-sm shadow-xl font-semibold" 
              asChild
            >
              <Link href="/projects/new">
                <FileText className="h-6 w-6 ltr:mr-2 rtl:ml-2" />
                {t.howItWorks.createProject}
              </Link>
            </Button>
          </div>

          {/* Contact Info in CTA */}
          <div className="pt-8 border-t border-white/20">
            <p className="text-white/80 mb-4">
              {t.common.contactUs}
            </p>
            <Button 
              size="lg" 
              variant="outline"
              className="bg-white/10 hover:bg-white/20 border-2 border-white/30 text-white backdrop-blur-sm font-semibold" 
              asChild
            >
              <Link href="/support">
                <MessageSquare className="h-5 w-5 ltr:mr-2 rtl:ml-2" />
                {t.nav.support}
              </Link>
            </Button>
          </div>
        </div>
      </motion.section>
    </div>
  );
}
