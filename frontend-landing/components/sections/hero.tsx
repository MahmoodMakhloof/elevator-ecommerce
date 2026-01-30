"use client";

import { useEffect, useState } from "react";
import { getHeroSection } from "@/lib/api";
import Image from "next/image";
import { motion } from "framer-motion";
import { ArrowLeft, TrendingUp, Users, Zap, Award } from "lucide-react";
import { useI18n } from "@/lib/i18n/context";

interface HeroData {
  slogan: string;
  description?: string;
  bannerImage?: string;
  ctaText?: string;
  ctaUrl?: string;
  isActive?: boolean;
}

const containerVariants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { staggerChildren: 0.1 } },
};

const itemVariants = {
  hidden: { opacity: 0, y: 20 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { type: "spring", damping: 25, stiffness: 100 },
  },
};

export function HeroSection() {
  const { t } = useI18n();
  const [hero, setHero] = useState<HeroData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchHero = async () => {
      try {
        const data = await getHeroSection();
        setHero(data);
      } catch (error) {
        setHero(null);
      } finally {
        setLoading(false);
      }
    };
    fetchHero();
  }, []);

  const displayHero =
    hero && hero.isActive !== false
      ? hero
      : {
          slogan: t.hero.title,
          description: t.hero.description,
          ctaText: t.hero.ctaMain,
          ctaUrl: "#contact",
        };

  const stats = [
    { value: "+100", label: t.hero.stats.projects, icon: TrendingUp },
    { value: "+45", label: t.hero.stats.engineering, icon: Award },
    { value: "+50", label: t.hero.stats.clients, icon: Users },
    { value: "24/7", label: t.hero.stats.support, icon: Zap },
  ];

  return (
    <section className="relative min-h-screen flex items-center justify-center overflow-hidden bg-[#0a0b0f] pt-20">
      {/* Enhanced background effects */}
      <div className="absolute inset-0 z-0">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_-20%,rgba(77,166,255,0.08),transparent_70%)]" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_80%_80%,rgba(139,92,246,0.05),transparent_60%)]" />
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#ffffff02_1px,transparent_1px),linear-gradient(to_bottom,#ffffff02_1px,transparent_1px)] bg-[size:80px_80px]" />
      </div>

      {displayHero.bannerImage && (
        <div className="absolute inset-0 z-0">
          <Image
            src={displayHero.bannerImage}
            alt="Montra Lifts Banner"
            fill
            className="object-cover opacity-[0.15]" 
            priority
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#0a0b0f] via-[#0a0b0f]/80 to-[#0a0b0f]" />
        </div>
      )}

      <div className="container-custom relative z-20 py-20">
        <motion.div
          variants={containerVariants}
          initial="hidden"
          animate="visible"
          className="max-w-6xl mx-auto text-center"
        >
          {/* Badge with glow */}
          <motion.div variants={itemVariants} className="mb-6">
            <span className="inline-flex items-center gap-2 py-2 px-5 rounded-full bg-primary/10 border border-primary/30 text-primary text-xs font-bold uppercase tracking-[0.2em] shadow-glow-sm">
              <span className="flex h-2 w-2 rounded-full bg-primary animate-pulse shadow-glow-sm" />
              {t.hero.badge}
            </span>
          </motion.div>

          {/* Main title with gradient */}
          <motion.div variants={itemVariants}>
            <h1 className="text-5xl md:text-7xl lg:text-8xl font-black text-white mb-8 leading-[1.05] tracking-tighter font-arabic">
              <span className="inline-block gradient-text">
                {displayHero.slogan}
              </span>
            </h1>
          </motion.div>

          <motion.p
            variants={itemVariants}
            className="text-lg md:text-xl text-slate-400 mb-12 max-w-3xl mx-auto leading-relaxed font-arabic"
          >
            {displayHero.description}
          </motion.p>

          {/* Enhanced CTA buttons */}
          <motion.div
            variants={itemVariants}
            className="flex flex-col sm:flex-row items-center justify-center gap-4 mb-24"
          >
            <a
              href={displayHero.ctaUrl}
              className="group w-full sm:w-auto px-10 py-4 bg-primary text-white rounded-xl font-bold shadow-glow-md flex items-center justify-center gap-3 transition-all hover:shadow-glow-lg hover:scale-105 active:scale-100 font-arabic"
            >
              {displayHero.ctaText}
              <ArrowLeft className="w-5 h-5 group-hover:-translate-x-1 transition-transform" />
            </a>
            <a
              href="#services"
              className="w-full sm:w-auto px-10 py-4 bg-white/5 text-white border border-white/20 rounded-xl font-bold hover:bg-white/10 hover:border-primary/40 transition-all backdrop-blur-sm font-arabic"
            >
              {t.hero.ctaSecondary}
            </a>
          </motion.div>

          {/* Enhanced stats cards */}
          <motion.div
            variants={containerVariants}
            className="grid grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6"
          >
            {stats.map((stat, index) => (
              <motion.div
                key={index}
                variants={itemVariants}
                className="relative p-6 rounded-2xl bg-white/[0.03] border border-white/10 backdrop-blur-md flex flex-col items-center text-center group hover:border-primary/50 hover:bg-white/[0.05] transition-all duration-300 hover:shadow-glow-sm"
              >
                <div className="mb-4 p-3 rounded-xl bg-primary/10 text-primary border border-primary/30 transition-all duration-300 group-hover:scale-110 group-hover:shadow-glow-sm">
                  <stat.icon className="w-6 h-6" />
                </div>
                <div className="text-3xl md:text-4xl font-black text-white mb-1 tracking-tight">
                  {stat.value}
                </div>
                <div className="text-xs text-slate-400 font-bold uppercase tracking-widest font-arabic leading-tight">
                  {stat.label}
                </div>
              </motion.div>
            ))}
          </motion.div>
        </motion.div>
      </div>
    </section>
  );
}