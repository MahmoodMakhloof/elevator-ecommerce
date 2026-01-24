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
  Cpu,
  Search,
  Settings,
  ChevronRight,
  Cog,
  DoorOpen,
  ArrowUp,
  Layers,
  Check,
  Smartphone,
} from "lucide-react";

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

  return (
    <div className="min-h-screen bg-white dark:bg-slate-950 pb-20 overflow-x-hidden">

      {/* --- 1. NEW HEADER / HERO SECTION --- */}
      <section className="relative pt-20 pb-32 overflow-hidden">
        {/* Background Pattern: Subtle Dot Matrix */}
        <div className="absolute inset-0 bg-[radial-gradient(#e5e7eb_1px,transparent_1px)] dark:bg-[radial-gradient(#1e293b_1px,transparent_1px)] [background-size:20px_20px] [mask-image:radial-gradient(ellipse_at_center,black_60%,transparent_100%)] z-0" />

        <div className="container relative z-10 px-4 md:px-6 mx-auto">
          <motion.div
            initial="hidden"
            animate="visible"
            variants={containerVariants}
            className="text-center max-w-4xl mx-auto space-y-8"
          >
            <motion.div variants={itemVariants} className="flex justify-center">
              <Badge variant="outline" className="px-4 py-2 rounded-full border-blue-200 bg-blue-50 text-blue-700 dark:bg-blue-900/20 dark:text-blue-300 dark:border-blue-800 backdrop-blur-sm">
                <Sparkles className="w-3.5 h-3.5 mr-2 inline-block text-blue-500" />
                {t.howItWorks.badge}
              </Badge>
            </motion.div>

            <motion.h1
              variants={itemVariants}
              className="text-5xl md:text-7xl font-bold tracking-tight text-slate-900 dark:text-white"
            >
              {t.howItWorks.title}
            </motion.h1>

            <motion.p
              variants={itemVariants}
              className="text-xl text-slate-600 dark:text-slate-400 leading-relaxed max-w-2xl mx-auto"
            >
              {t.howItWorks.description}
            </motion.p>

            <motion.div variants={itemVariants} className="flex flex-col sm:flex-row gap-4 justify-center pt-8">
              <Button size="lg" className="h-14 px-8 rounded-full text-lg shadow-xl shadow-blue-500/20 bg-blue-600 hover:bg-blue-700 transition-transform hover:scale-105" asChild>
                <Link href="/items">
                  <ShoppingCart className="mr-2 h-5 w-5" />
                  {t.howItWorks.startShopping}
                </Link>
              </Button>
              <Button size="lg" variant="outline" className="h-14 px-8 rounded-full text-lg border-2 hover:bg-slate-50 dark:hover:bg-slate-900 transition-transform hover:scale-105" asChild>
                <Link href="/projects/new">
                  <FileText className="mr-2 h-5 w-5" />
                  {t.howItWorks.createProject}
                </Link>
              </Button>
            </motion.div>
          </motion.div>
        </div>
      </section>

      <div className="container mx-auto px-4 md:px-6 space-y-32">

        {/* --- 2. OPTION 1: SHOPPING (Designed as Parts Grid) --- */}
        <section className="relative">
          <div className="grid lg:grid-cols-2 gap-16 items-center">

            {/* Visual: Mock E-commerce Grid */}
            <motion.div
              initial={{ opacity: 0, x: -50 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              className="relative order-2 lg:order-1"
            >
              <div className="relative p-6 rounded-[2.5rem] bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <div className="grid grid-cols-2 gap-4">
                  {/* Mock Product Card 1: Motor */}
                  <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 space-y-3 hover:shadow-md transition-shadow">
                    <div className="aspect-square rounded-xl bg-slate-100 dark:bg-slate-900 flex items-center justify-center text-slate-400">
                      <Cog className="w-10 h-10" />
                    </div>
                    <div>
                      <div className="h-4 w-3/4 bg-slate-200 dark:bg-slate-700 rounded mb-2" />
                      <div className="flex justify-between items-center">
                        <div className="h-3 w-1/3 bg-slate-100 dark:bg-slate-700 rounded" />
                        <div className="w-6 h-6 rounded-full bg-blue-100 dark:bg-blue-900 text-blue-600 flex items-center justify-center">
                          <Check className="w-3 h-3" />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Mock Product Card 2: Door */}
                  <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 space-y-3 hover:shadow-md transition-shadow translate-y-8">
                    <div className="aspect-square rounded-xl bg-slate-100 dark:bg-slate-900 flex items-center justify-center text-slate-400">
                      <DoorOpen className="w-10 h-10" />
                    </div>
                    <div>
                      <div className="h-4 w-2/3 bg-slate-200 dark:bg-slate-700 rounded mb-2" />
                      <div className="flex justify-between items-center">
                        <div className="h-3 w-1/3 bg-slate-100 dark:bg-slate-700 rounded" />
                        <div className="w-6 h-6 rounded-full bg-blue-600 text-white flex items-center justify-center">
                          <ShoppingCart className="w-3 h-3" />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Mock Product Card 3: COP */}
                  <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 space-y-3 hover:shadow-md transition-shadow">
                    <div className="aspect-square rounded-xl bg-slate-100 dark:bg-slate-900 flex items-center justify-center text-slate-400">
                      <Smartphone className="w-10 h-10" />
                    </div>
                    <div>
                      <div className="h-4 w-1/2 bg-slate-200 dark:bg-slate-700 rounded mb-2" />
                      <div className="flex justify-between items-center">
                        <div className="h-3 w-1/3 bg-slate-100 dark:bg-slate-700 rounded" />
                        <div className="w-6 h-6 rounded-full bg-blue-100 dark:bg-blue-900 text-blue-600 flex items-center justify-center">
                          <Check className="w-3 h-3" />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Mock Product Card 4: Generic */}
                  <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 space-y-3 hover:shadow-md transition-shadow translate-y-8">
                    <div className="aspect-square rounded-xl bg-slate-100 dark:bg-slate-900 flex items-center justify-center text-slate-400">
                      <ArrowUp className="w-10 h-10" />
                    </div>
                    <div>
                      <div className="h-4 w-3/4 bg-slate-200 dark:bg-slate-700 rounded mb-2" />
                      <div className="flex justify-between items-center">
                        <div className="h-3 w-1/3 bg-slate-100 dark:bg-slate-700 rounded" />
                        <div className="w-6 h-6 rounded-full bg-blue-100 dark:bg-blue-900 text-blue-600 flex items-center justify-center">
                          <Check className="w-3 h-3" />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>

            {/* Content Side */}
            <motion.div
              initial={{ opacity: 0, x: 20 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              className="order-1 lg:order-2 space-y-8"
            >
              <div className="space-y-4">
                <Badge className="bg-cyan-100 text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-300 px-4 py-1.5">
                  {t.howItWorks.option1.whenToUse}
                </Badge>
                <h2 className="text-4xl font-bold tracking-tight text-slate-900 dark:text-white">
                  {t.howItWorks.option1.title}
                </h2>
                <p className="text-lg text-slate-600 dark:text-slate-400 leading-relaxed">
                  {t.howItWorks.option1.description}
                </p>
              </div>

              <div className="grid gap-4">
                {[
                  { title: t.howItWorks.option1.step1, icon: Search, desc: "Browse categories like Motors, Doors, Rails" },
                  { title: t.howItWorks.option1.step2, icon: ShoppingCart, desc: "Add specific spare parts to your cart" },
                  { title: t.howItWorks.option1.step3, icon: Package, desc: "Fast checkout and direct shipping" },
                ].map((step, idx) => (
                  <div key={idx} className="flex items-start gap-4 p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-800">
                    <div className="mt-1 w-10 h-10 rounded-full bg-white dark:bg-slate-800 flex items-center justify-center shadow-sm text-blue-600 border border-slate-100 dark:border-slate-700">
                      <step.icon className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="font-semibold text-lg text-slate-900 dark:text-white">{step.title}</h4>
                      <p className="text-sm text-slate-500">{step.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </motion.div>
          </div>
        </section>

        {/* --- 3. OPTION 2: AUTO BOM (Project Based) --- */}
        <section className="relative rounded-[3rem] bg-slate-900 overflow-hidden text-white py-20 px-6 md:px-12">
          {/* Tech Grid Background */}
          <div className="absolute inset-0 bg-[linear-gradient(to_right,#ffffff05_1px,transparent_1px),linear-gradient(to_bottom,#ffffff05_1px,transparent_1px)] bg-[size:32px_32px] opacity-20" />

          <div className="relative z-10 max-w-6xl mx-auto text-center space-y-12">
            <div className="space-y-6">
              <Badge className="bg-purple-500/20 text-purple-300 border-purple-500/30 px-6 py-2">
                <Zap className="w-4 h-4 mr-2" />
                {t.howItWorks.option2.whenToUse}
              </Badge>
              <h2 className="text-4xl md:text-5xl font-bold">
                {t.howItWorks.option2.title}
              </h2>
              <p className="text-slate-300 text-lg max-w-2xl mx-auto">
                {t.howItWorks.option2.description}
              </p>
            </div>

            {/* Process Pipeline Visual */}
            <div className="grid md:grid-cols-3 gap-8 relative pt-8">
              {/* Connecting Lines */}
              <div className="hidden md:block absolute top-20 left-1/4 right-1/4 h-0.5 bg-gradient-to-r from-transparent via-purple-500 to-transparent opacity-50" />

              {[
                {
                  icon: FileText,
                  title: t.howItWorks.option2.step1,
                  sub: "Define Specs"
                },
                {
                  icon: Cpu,
                  title: "AI Generation",
                  sub: "Auto-BOM Created",
                  highlight: true
                },
                {
                  icon: Users,
                  title: t.howItWorks.option2.step3,
                  sub: "Receive Bids"
                }
              ].map((item, i) => (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.2 }}
                  viewport={{ once: true }}
                  className="relative z-10 flex flex-col items-center"
                >
                  <div className={`w-20 h-20 rounded-2xl flex items-center justify-center mb-6 shadow-xl ${item.highlight
                    ? 'bg-gradient-to-br from-purple-600 to-indigo-600 text-white scale-110 ring-4 ring-purple-500/20'
                    : 'bg-slate-800 border border-slate-700 text-slate-300'
                    }`}>
                    <item.icon className="w-8 h-8" />
                  </div>
                  <h3 className="text-xl font-bold mb-1">{item.title}</h3>
                  <p className="text-slate-400 text-sm">{item.sub}</p>
                </motion.div>
              ))}
            </div>

            <div className="pt-8">
              <Button size="lg" className="h-14 px-10 bg-white text-slate-900 hover:bg-slate-100 font-bold rounded-full" asChild>
                <Link href="/projects/new">
                  Try Auto BOM
                  <ArrowRight className="ml-2 w-5 h-5" />
                </Link>
              </Button>
            </div>
          </div>
        </section>

        {/* --- 4. OPTION 3: CABIN CONFIGURATOR (Spec & Material Selection) --- */}
        <section className="container mx-auto">
          <div className="grid lg:grid-cols-12 gap-12 items-center">

            <div className="lg:col-span-5 space-y-8 order-2 lg:order-1">
              <Badge className="bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-300 px-4 py-1.5">
                {t.howItWorks.option3.whenToUse}
              </Badge>
              <h2 className="text-4xl font-bold tracking-tight text-slate-900 dark:text-white">
                {t.howItWorks.option3.title}
              </h2>
              <p className="text-lg text-slate-600 dark:text-slate-400 leading-relaxed">
                {t.howItWorks.option3.description}
              </p>
              <div className="space-y-4 pt-4">
                {[
                  "Choose Wall Finishes (Steel, Wood, Glass)",
                  "Select Flooring Materials & Patterns",
                  "Configure Accessories (Handrails, Mirrors)",
                  "Get Pricing for your Configuration"
                ].map((feat, i) => (
                  <div key={i} className="flex items-start gap-3">
                    <CheckCircle2 className="w-5 h-5 text-orange-500 mt-1 flex-shrink-0" />
                    <span className="font-medium text-slate-700 dark:text-slate-300">{feat}</span>
                  </div>
                ))}
              </div>
              <Button size="lg" className="mt-4 bg-orange-600 hover:bg-orange-700 text-white rounded-full px-8" asChild>
                <Link href="/projects/new">
                  {t.howItWorks.designCabin} <ArrowRight className="ml-2 w-4 h-4" />
                </Link>
              </Button>
            </div>

            {/* Visual: Configuration UI Interface (Not 3D) */}
            <div className="lg:col-span-7 order-1 lg:order-2">
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                whileInView={{ opacity: 1, scale: 1 }}
                viewport={{ once: true }}
                className="relative rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden p-6"
              >
                {/* Mock UI Header */}
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4 mb-6">
                  <div className="flex items-center gap-2">
                    <Settings className="w-5 h-5 text-slate-400" />
                    <span className="font-bold text-slate-700 dark:text-white">Cabin Configurator</span>
                  </div>
                  <div className="text-xs font-mono text-slate-400">Step 2 of 4</div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Left Col: Selections */}
                  <div className="space-y-6">

                    {/* Material Group */}
                    <div className="space-y-3">
                      <label className="text-sm font-semibold text-slate-500 uppercase tracking-wider">Wall Material</label>
                      <div className="grid grid-cols-3 gap-3">
                        <div className="h-12 rounded-lg bg-gradient-to-br from-slate-200 to-slate-300 ring-2 ring-orange-500 ring-offset-2 cursor-pointer relative">
                          <div className="absolute -top-2 -right-2 bg-orange-500 text-white rounded-full p-0.5"><Check className="w-3 h-3" /></div>
                        </div>
                        <div className="h-12 rounded-lg bg-[url('https://placehold.co/40x40/8B4513/FFFFFF/png')] bg-cover opacity-50 cursor-pointer border border-slate-200" />
                        <div className="h-12 rounded-lg bg-gradient-to-br from-yellow-100 to-yellow-200 opacity-50 cursor-pointer border border-slate-200" />
                      </div>
                      <p className="text-xs text-slate-400">Selected: Brushed Stainless Steel</p>
                    </div>

                    {/* Floor Group */}
                    <div className="space-y-3">
                      <label className="text-sm font-semibold text-slate-500 uppercase tracking-wider">Flooring</label>
                      <div className="space-y-2">
                        <div className="flex items-center justify-between p-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                          <span className="text-sm">Granite - Black Galaxy</span>
                          <div className="w-4 h-4 rounded-full border border-slate-300" />
                        </div>
                        <div className="flex items-center justify-between p-3 rounded-lg bg-orange-50 dark:bg-orange-900/10 border border-orange-200 dark:border-orange-800">
                          <span className="text-sm font-medium text-orange-700">PVC - Wood Pattern</span>
                          <div className="w-4 h-4 rounded-full border-[5px] border-orange-500" />
                        </div>
                      </div>
                    </div>

                  </div>

                  {/* Right Col: Summary */}
                  <div className="bg-slate-50 dark:bg-slate-800/50 rounded-xl p-5 space-y-4">
                    <h4 className="font-semibold text-sm">Configuration Summary</h4>
                    <div className="space-y-3">
                      <div className="flex justify-between text-sm">
                        <span className="text-slate-500">Cabin Type</span>
                        <span>Passenger</span>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span className="text-slate-500">Capacity</span>
                        <span>6 Persons</span>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span className="text-slate-500">Walls</span>
                        <span>Stainless Steel</span>
                      </div>
                      <div className="h-px bg-slate-200 dark:bg-slate-700 my-2" />
                      <div className="flex justify-between items-center">
                        <span className="font-bold">Estimated</span>
                        <span className="text-green-600 font-mono font-bold">$ --,--</span>
                      </div>
                    </div>
                  </div>
                </div>
              </motion.div>
            </div>
          </div>
        </section>

        {/* --- 5. BENEFITS GRID --- */}
        <section className="py-8">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold mb-4 text-slate-900 dark:text-white">{t.howItWorks.whyChoose}</h2>
          </div>
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            {benefits.map((benefit, index) => (
              <motion.div
                key={index}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.1 }}
                viewport={{ once: true }}
              >
                <Card className="h-full border border-slate-100 dark:border-slate-800 shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all duration-300">
                  <CardContent className="p-8 space-y-4">
                    <div className="w-12 h-12 rounded-lg bg-blue-50 dark:bg-blue-900/20 flex items-center justify-center mb-4 text-blue-600 dark:text-blue-400">
                      <benefit.icon className="h-6 w-6" />
                    </div>
                    <h3 className="text-lg font-bold text-slate-900 dark:text-white">{benefit.title}</h3>
                    <p className="text-slate-500 dark:text-slate-400 text-sm leading-relaxed">
                      {benefit.description}
                    </p>
                  </CardContent>
                </Card>
              </motion.div>
            ))}
          </div>
        </section>

        {/* --- 6. FINAL CTA --- */}
        <section className="relative rounded-3xl overflow-hidden bg-blue-600 dark:bg-blue-700 text-white text-center py-20 px-6">
          <div className="absolute inset-0 bg-[url('data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNjAiIGhlaWdodD0iNjAiIHZpZXdCb3g9IjAgMCA2MCA2MCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48ZyBmaWxsPSJub25lIiBmaWxsLXJ1bGU9ImV2ZW5vZGQiPjxnIGZpbGw9IiNmZmYiIGZpbGwtb3BhY2l0eT0iMC4wNSI+PHBhdGggZD0iTTAgMGg2MHY2MEgwXnoiLz48L2c+PC9nPjwvc3ZnPg==')] opacity-20" />
          <div className="relative z-10 space-y-8 max-w-3xl mx-auto">
            <h2 className="text-4xl font-bold">{t.howItWorks.readyTitle}</h2>
            <p className="text-blue-100 text-lg">{t.howItWorks.readyDescription}</p>
            <Button size="lg" className="h-14 px-12 bg-white text-blue-600 hover:bg-blue-50 font-bold rounded-full shadow-lg" asChild>
              <Link href="/projects/new">Get Started Now</Link>
            </Button>
          </div>
        </section>

      </div>
    </div>
  );
}