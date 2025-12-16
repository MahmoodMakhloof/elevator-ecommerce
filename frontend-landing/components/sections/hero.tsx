'use client';

import { useEffect, useState } from 'react';
import { getHeroSection } from '@/lib/api';
import Image from 'next/image';
import { motion } from 'framer-motion';
import { ArrowRight, Package, TrendingUp, Users, Zap } from 'lucide-react';

interface HeroData {
  slogan: string;
  description?: string;
  bannerImage?: string;
  ctaText?: string;
  ctaUrl?: string;
  isActive?: boolean;
}

const fallbackHero: HeroData = {
  slogan: 'مصاعد مونترا',
  description:
    'نقدّم خدمات توريد وتركيب وصيانة المصاعد بأعلى معايير الجودة والسلامة. منذ عام 2020، نفذنا العديد من المشاريع في مختلف القطاعات، ونسعى دائمًا لتقديم حلول مبتكرة تلبي تطلعات عملائنا.',
  ctaText: 'استكشف الخدمات',
  ctaUrl: '/marketplace',
  bannerImage: '',
  isActive: true,
};

const stats = [
  { value: '+50', label: 'عملائنا من الأفراد', icon: Users },
  { value: '+15', label: 'عملائنا من المؤسسات الحكومية والشركات', icon: Package },
  { value: '+100', label: 'مصعد تم تركيبه', icon: TrendingUp },
  { value: '+65', label: 'مشروع تم تنفيذه', icon: Zap },
];

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.1,
    },
  },
};

const itemVariants = {
  hidden: { opacity: 0, y: 30 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      type: 'spring',
      damping: 12,
      stiffness: 100,
    },
  },
};

export function HeroSection() {
  const [hero, setHero] = useState<HeroData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchHero = async () => {
      try {
        const data = await getHeroSection();
        setHero(data);
      } catch (error) {
        console.error('Failed to fetch hero section:', error);
        setHero(fallbackHero);
      } finally {
        setLoading(false);
      }
    };

    fetchHero();
  }, []);

  if (loading) {
    return (
      <section className="relative min-h-[90vh] flex items-center justify-center overflow-hidden bg-darker-bg">
        <div className="container-custom relative z-10">
          <div className="max-w-4xl mx-auto text-center">
            <div className="h-12 bg-white/10 animate-pulse rounded-lg w-3/4 mx-auto mb-6" />
            <div className="h-6 bg-white/10 animate-pulse rounded-lg w-1/2 mx-auto mb-8" />
            <div className="flex justify-center gap-4">
              <div className="h-12 w-40 bg-white/10 animate-pulse rounded-xl" />
              <div className="h-12 w-40 bg-white/10 animate-pulse rounded-xl" />
            </div>
          </div>
        </div>
      </section>
    );
  }

  const displayHero = hero && hero.isActive !== false ? hero : fallbackHero;

  return (
    <section className="relative min-h-[95vh] flex items-center justify-center overflow-hidden bg-darker-bg">
      <div className="absolute inset-0 z-0 opacity-20">
        <div className="absolute inset-0 bg-[radial-gradient(#ffffff33_1px,transparent_1px)] [background-size:60px_60px]" />
      </div>

      {displayHero.bannerImage && (
        <div className="absolute inset-0 z-10">
          <Image
            src={displayHero.bannerImage}
            alt="Hero Background"
            fill
            className="object-cover opacity-30 blur-sm"
            priority
          />
          <div className="absolute inset-0 bg-gradient-to-b from-darker-bg/95 via-darker-bg/80 to-darker-bg/95" />
        </div>
      )}

      <div className="absolute top-1/4 left-1/4 h-72 w-72 bg-primary/20 rounded-full mix-blend-lighten filter blur-3xl opacity-30 animate-pulse-slow z-10" />
      <div className="absolute bottom-1/4 right-1/4 h-64 w-64 bg-purple-600/20 rounded-full mix-blend-lighten filter blur-3xl opacity-30 animate-pulse-slow delay-1000 z-10" />

      <div className="container-custom relative z-20 pt-24 pb-32">
        <motion.div
          variants={containerVariants}
          initial="hidden"
          animate="visible"
          className="max-w-5xl mx-auto text-center"
        >
          <motion.div variants={itemVariants}>
            <span className="inline-flex items-center gap-2 py-2 px-4 rounded-full bg-primary/10 border border-primary/30 text-primary text-sm font-medium mb-6 backdrop-blur-md shadow-lg shadow-primary/10 font-arabic group cursor-pointer transition-transform hover:scale-[1.02]">
              <Zap className="w-4 h-4 text-yellow-400 animate-pulse" />
              أكبر سوق للمصاعد في مصر
            </span>
          </motion.div>

          <motion.div variants={itemVariants}>
            <h1 className="text-5xl md:text-7xl lg:text-8xl font-extrabold text-white mb-6 leading-tight tracking-tighter font-arabic bg-clip-text text-transparent bg-gradient-to-b from-white to-slate-300">
              {displayHero.slogan || 'حلول المصاعد للمباني الحديثة'}
            </h1>
          </motion.div>

          <motion.div variants={itemVariants}>
            <p className="text-xl md:text-2xl text-slate-400 mb-12 max-w-4xl mx-auto leading-relaxed font-arabic">
              {displayHero.description || 'قطع غيار متميزة، صيانة احترافية، واستشارات متخصصة'}
            </p>
          </motion.div>

          <motion.div
            variants={itemVariants}
            className="flex flex-col sm:flex-row items-center justify-center gap-6 mb-20"
          >
            <a
              href={displayHero.ctaUrl || '/marketplace'}
              className="w-full sm:w-auto px-10 py-4 bg-primary text-white rounded-2xl font-bold shadow-2xl shadow-primary/40 flex items-center justify-center gap-3 group transition-all duration-300 hover:scale-[1.05] hover:shadow-primary/60 transform ring-4 ring-primary/20 hover:ring-primary/40 font-arabic"
            >
              {displayHero.ctaText || 'استكشف الخدمات'}
              <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
            </a>
            <a
              href="/marketplace"
              className="w-full sm:w-auto px-10 py-4 bg-white/5 text-white border border-white/20 rounded-2xl font-semibold backdrop-blur-lg flex items-center justify-center gap-3 transition-all duration-300 hover:bg-white/10 hover:border-white/40 font-arabic"
            >
              تصفح المتجر
            </a>
          </motion.div>

          <motion.div
            variants={containerVariants}
            initial="hidden"
            animate="visible"
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8 max-w-6xl mx-auto pt-10"
          >
            {stats.map((stat, index) => (
              <motion.div
                key={index}
                variants={itemVariants}
                className="p-6 rounded-3xl bg-white/5 border border-white/10 backdrop-blur-lg hover:bg-white/10 transition-all duration-300 shadow-xl shadow-black/30 hover:shadow-primary/20 transform hover:scale-[1.02] cursor-default"
              >
                <div className="flex items-center justify-center sm:justify-start gap-4">
                  <div className="p-4 rounded-xl bg-primary/20 text-primary border border-primary/40 shadow-inner shadow-primary/50">
                    <stat.icon className="w-7 h-7" />
                  </div>
                  <div className="text-right sm:text-left">
                    <div className="text-3xl font-extrabold text-white">{stat.value}</div>
                    <div className="text-sm text-slate-400 font-arabic">{stat.label}</div>
                  </div>
                </div>
              </motion.div>
            ))}
          </motion.div>
        </motion.div>
      </div>
    </section>
  );
}
