"use client";

import { useEffect, useState } from "react";
import { getHeroSection } from "@/lib/api";
import Image from "next/image";
import { motion } from "framer-motion";
import { ArrowLeft, TrendingUp, Users, Zap, Award } from "lucide-react";

interface HeroData {
  slogan: string;
  description?: string;
  bannerImage?: string;
  ctaText?: string;
  ctaUrl?: string;
  isActive?: boolean;
}

const stats = [
  { value: "+100", label: "مصعد تم تركيبه", icon: TrendingUp },
  { value: "+45", label: "مشروع هندسي", icon: Award },
  { value: "+50", label: "عميل نعتز بهم", icon: Users },
  { value: "24/7", label: "دعم فني وطوارئ", icon: Zap },
];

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
          slogan: "الريادة في حلول المصاعد الذكية",
          description:
            "شركة مونترا للمصاعد: خبرة هندسية في توريد وتركيب وصيانة المصاعد الإيطالية بأعلى معايير الأمان العالمية في مصر.",
          ctaText: "ابدأ مشروعك معنا",
          ctaUrl: "#contact",
        };

  return (
    // 🚀 تم تغيير الخلفية لدرجة رمادي داكن (#121214) بدلاً من الأسود الصريح
    <section className="relative min-h-screen flex items-center justify-center overflow-hidden bg-[#121214] pt-20">
      {/* ===== Hero Background Layer ===== */}
      <div className="absolute inset-0 z-0 overflow-hidden">
        {/* 🌌 إضاءة خلفية (Radial Light) */}
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_-20%,rgba(255,255,255,0.04),transparent_70%)]" />

        {/* 🧩 Grid خفيف جدًا */}
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#ffffff05_1px,transparent_1px),linear-gradient(to_bottom,#ffffff05_1px,transparent_1px)] bg-[size:60px_60px] opacity-40" />

        {/* 🖼️ صورة الخلفية (ملونة) */}
        {displayHero.bannerImage && (
          <div className="absolute inset-0">
            <Image
              src={displayHero.bannerImage}
              alt="Montra Lifts"
              fill
              priority
              className="object-cover opacity-[0.18] saturate-90 brightness-90"
            />

            {/* 🎭 Overlay سينمائي */}
            <div className="absolute inset-0 bg-gradient-to-b from-[#121214] via-transparent to-[#121214]" />
          </div>
        )}
      </div>

      <div className="container-custom relative z-20 py-20">
        <motion.div
          variants={containerVariants}
          initial="hidden"
          animate="visible"
          className="max-w-6xl mx-auto text-center"
        >
          {/* Badge */}
          <motion.div variants={itemVariants} className="mb-6">
            <span className="inline-flex items-center gap-2 py-1.5 px-4 rounded-lg bg-white/5 border border-white/10 text-primary text-[11px] font-bold uppercase tracking-[0.2em]">
              <span className="flex h-2 w-2 rounded-full bg-primary animate-pulse" />
              أعلى معايير الأمان الإيطالية
            </span>
          </motion.div>

          {/* العنوان الرئيسي: رزين وفخم */}
          <motion.div variants={itemVariants}>
            <h1 className="text-5xl md:text-7xl lg:text-8xl font-black text-white mb-8 leading-[1.1] tracking-tighter font-arabic">
              {displayHero.slogan}
            </h1>
          </motion.div>

          <motion.p
            variants={itemVariants}
            className="text-lg md:text-xl text-slate-400 mb-12 max-w-3xl mx-auto leading-relaxed font-arabic"
          >
            {displayHero.description}
          </motion.p>

          {/* الأزرار: تصميم Enterprise صلب */}
          <motion.div
            variants={itemVariants}
            className="flex flex-col sm:flex-row items-center justify-center gap-4 mb-24"
          >
            <a
              href={displayHero.ctaUrl}
              className="w-full sm:w-auto px-10 py-4 bg-primary text-white rounded-lg font-bold shadow-lg shadow-primary/20 flex items-center justify-center gap-3 transition-all hover:bg-primary/90 active:scale-95 font-arabic"
            >
              {displayHero.ctaText}
              <ArrowLeft className="w-5 h-5" />
            </a>
            <a
              href="#services"
              className="w-full sm:w-auto px-10 py-4 bg-white/5 text-white border border-white/10 rounded-lg font-bold hover:bg-white/10 transition-all font-arabic"
            >
              خدمات الصيانة
            </a>
          </motion.div>

          {/* 🚀 الإحصائيات: تم إظهار الأيقونات بشكل واضح واحترافي */}
          <motion.div
            variants={containerVariants}
            className="grid grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6"
          >
            {stats.map((stat, index) => (
              <motion.div
                key={index}
                variants={itemVariants}
                className="relative p-6 rounded-xl bg-[#1a1a1c] border border-white/5 flex flex-col items-center text-center group hover:border-primary/40 transition-all"
              >
                <div className="mb-4 p-3 rounded-lg bg-primary/10 text-primary border border-primary/20 transition-transform group-hover:scale-110">
                  <stat.icon className="w-6 h-6" />
                </div>
                <div className="text-3xl md:text-4xl font-black text-white mb-1 tracking-tight">
                  {stat.value}
                </div>
                <div className="text-[11px] text-slate-500 font-bold uppercase tracking-widest font-arabic leading-tight">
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
