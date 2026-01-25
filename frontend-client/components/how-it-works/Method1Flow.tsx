"use client";

import { motion } from "framer-motion";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  ShoppingCart,
  CheckCircle2,
  Search,
  Package,
  Cog,
  Settings,
  DoorOpen,
  ArrowUp,
  Users,
  Cpu,
  Zap,
  Clock,
  Sparkles,
} from "lucide-react";

interface Method1FlowProps {
  t: any;
  locale: string;
  isRTL: boolean;
}

export function Method1Flow({ t, locale, isRTL }: Method1FlowProps) {
  return (
    <section className="relative max-w-6xl mx-auto">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        transition={{ duration: 0.6 }}
        className="space-y-12"
      >
        {/* Header */}
        <div className="text-center space-y-5 max-w-3xl mx-auto">
          <Badge className="bg-blue-50 text-blue-700 dark:bg-blue-900/20 dark:text-blue-300 border-0">
            {t.howItWorks.option1.whenToUse}
          </Badge>
          <h2 className="text-3xl lg:text-4xl font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
            {t.howItWorks.option1.title}
          </h2>
          <p className="text-base text-slate-600 dark:text-slate-400 leading-relaxed">
            {t.howItWorks.option1.description}
          </p>
        </div>

        {/* Simplified Flow - 3 Main Steps */}
        <div className="grid md:grid-cols-3 gap-6 relative">
          
          {/* Step 1: Browse & Order */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: 0.1 }}
            className="relative"
          >
            <div className="rounded-2xl bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-700 shadow-lg overflow-hidden hover:shadow-xl transition-all h-full">
              {/* Step Number */}
              <div className="absolute top-4 left-4 w-10 h-10 rounded-xl bg-blue-500 text-white flex items-center justify-center text-lg font-bold shadow-lg z-10">
                1
              </div>
              
              {/* Header */}
              <div className="bg-blue-500 px-6 py-4 mt-0 text-center">
                <div className={`flex items-center justify-center gap-2 mb-2 ${isRTL ? 'flex-row-reverse' : ''}`}>
                  <Search className="w-5 h-5 text-white" />
                  <span className="font-bold text-white">
                    {locale === 'ar' ? 'تصفح واطلب' : 'Browse & Order'}
                  </span>
                </div>
                <p className="text-white/80 text-sm">
                  {locale === 'ar' ? 'ابحث عن القطع المطلوبة' : 'Find the parts you need'}
                </p>
              </div>
              
              {/* Content */}
              <div className="p-6 space-y-4">
                <div className="grid grid-cols-3 gap-2">
                  {[Package, Cog, Settings, DoorOpen, ArrowUp, Package].map((Icon, idx) => (
                    <div 
                      key={idx} 
                      className="aspect-square rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center hover:scale-105 transition-all"
                    >
                      <Icon className="w-6 h-6 text-slate-600 dark:text-slate-300" />
                    </div>
                  ))}
                </div>
                
                <div className="pt-2 text-center">
                  <Badge className="bg-blue-50 text-blue-700 dark:bg-blue-900/20 dark:text-blue-300 border-0">
                    {locale === 'ar' ? '12,000+ منتج' : '12k+ Products'}
                  </Badge>
                </div>
              </div>
            </div>
          </motion.div>

          {/* Step 2: Auto Assignment */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: 0.2 }}
            className="relative"
          >
            <div className="rounded-2xl bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-700 shadow-lg overflow-hidden hover:shadow-xl transition-all h-full">
              {/* Step Number */}
              <div className="absolute top-4 left-4 w-10 h-10 rounded-xl bg-orange-500 text-white flex items-center justify-center text-lg font-bold shadow-lg z-10">
                2
              </div>
              
              {/* Header */}
              <div className="bg-orange-500 px-6 py-4 mt-0 text-center">
                <div className={`flex items-center justify-center gap-2 mb-2 ${isRTL ? 'flex-row-reverse' : ''}`}>
                  <Cpu className="w-5 h-5 text-white" />
                  <span className="font-bold text-white">
                    {locale === 'ar' ? 'توزيع تلقائي' : 'Auto Assignment'}
                  </span>
                </div>
                <p className="text-white/80 text-sm">
                  {locale === 'ar' ? 'أفضل الموردين تلقائياً' : 'Best traders automatically'}
                </p>
              </div>
              
              {/* Content */}
              <div className="p-6 space-y-3">
                {[
                  { name: locale === 'ar' ? 'مورد أ' : 'Trader A', rating: '4.9', items: '3' },
                  { name: locale === 'ar' ? 'مورد ب' : 'Trader B', rating: '4.8', items: '2' },
                ].map((trader, idx) => (
                  <div 
                    key={idx} 
                    className={`p-4 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 ${isRTL ? 'text-right' : ''}`}
                  >
                    <div className={`flex items-center justify-between mb-2 ${isRTL ? 'flex-row-reverse' : ''}`}>
                      <div className={`flex items-center gap-2 ${isRTL ? 'flex-row-reverse' : ''}`}>
                        <div className="w-8 h-8 rounded-lg bg-orange-500 flex items-center justify-center">
                          <Users className="w-4 h-4 text-white" />
                        </div>
                        <span className="font-bold text-sm text-slate-900 dark:text-white">{trader.name}</span>
                      </div>
                      <Badge className="bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-300 text-xs">
                        ⭐ {trader.rating}
                      </Badge>
                    </div>
                    <div className={`flex items-center justify-between text-sm ${isRTL ? 'flex-row-reverse' : ''}`}>
                      <span className="text-slate-500">{locale === 'ar' ? 'المنتجات' : 'Items'}</span>
                      <span className="font-medium text-slate-900 dark:text-white">{trader.items}</span>
                    </div>
                  </div>
                ))}
                
                <div className="pt-2 text-center">
                  <Badge className="bg-orange-50 text-orange-700 dark:bg-orange-900/20 dark:text-orange-300 border-0">
                    <Zap className="w-3 h-3 inline mr-1" />
                    {locale === 'ar' ? 'أفضل سعر + توفر' : 'Best Price + Stock'}
                  </Badge>
                </div>
              </div>
            </div>
          </motion.div>

          {/* Step 3: Delivery */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: 0.3 }}
            className="relative"
          >
            <div className="rounded-2xl bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-700 shadow-lg overflow-hidden hover:shadow-xl transition-all h-full">
              {/* Step Number */}
              <div className="absolute top-4 left-4 w-10 h-10 rounded-xl bg-green-500 text-white flex items-center justify-center text-lg font-bold shadow-lg z-10">
                3
              </div>
              
              {/* Header */}
              <div className="bg-green-500 px-6 py-4 mt-0 text-center">
                <div className={`flex items-center justify-center gap-2 mb-2 ${isRTL ? 'flex-row-reverse' : ''}`}>
                  <CheckCircle2 className="w-5 h-5 text-white" />
                  <span className="font-bold text-white">
                    {locale === 'ar' ? 'التوصيل' : 'Delivery'}
                  </span>
                </div>
                <p className="text-white/80 text-sm">
                  {locale === 'ar' ? 'توصيل مستقل لكل مورد' : 'Independent delivery per trader'}
                </p>
              </div>
              
              {/* Content */}
              <div className="p-6 space-y-3">
                {[
                  { label: locale === 'ar' ? 'طلب فرعي 1' : 'Sub-Order 1', status: locale === 'ar' ? 'تم التوصيل' : 'Delivered', icon: CheckCircle2, color: 'text-green-600' },
                  { label: locale === 'ar' ? 'طلب فرعي 2' : 'Sub-Order 2', status: locale === 'ar' ? 'في الطريق' : 'In Transit', icon: Clock, color: 'text-orange-600' },
                ].map((delivery, idx) => (
                  <div 
                    key={idx} 
                    className={`flex items-center justify-between p-4 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 ${isRTL ? 'flex-row-reverse' : ''}`}
                  >
                    <div className={`flex items-center gap-3 ${isRTL ? 'flex-row-reverse' : ''}`}>
                      <delivery.icon className={`w-5 h-5 ${delivery.color}`} />
                      <span className="text-sm font-medium text-slate-900 dark:text-white">{delivery.label}</span>
                    </div>
                    <span className={`text-sm ${delivery.color} font-medium`}>{delivery.status}</span>
                  </div>
                ))}
                
                <div className="pt-2 text-center">
                  <Badge className="bg-green-50 text-green-700 dark:bg-green-900/20 dark:text-green-300 border-0">
                    <Sparkles className="w-3 h-3 inline mr-1" />
                    {locale === 'ar' ? 'تتبع مباشر' : 'Live Tracking'}
                  </Badge>
                </div>
              </div>
            </div>
          </motion.div>

        </div>

        {/* CTA Button */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ delay: 0.4 }}
          className="text-center"
        >
          <Button size="lg" className="h-12 px-8 rounded-lg" asChild>
            <Link href="/items" className={isRTL ? 'flex-row-reverse' : ''}>
              <ShoppingCart className={`w-5 h-5 ${isRTL ? 'mr-0 ml-2' : 'mr-2'}`} />
              {t.howItWorks.startShopping}
            </Link>
          </Button>
        </motion.div>
      </motion.div>
    </section>
  );
}
