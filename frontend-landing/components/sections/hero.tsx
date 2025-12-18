"use client";

import { useEffect, useState } from "react";
import { getHeroSection } from "@/lib/api";
import Image from "next/image";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  Package,
  TrendingUp,
  Users,
  Zap,
  Award,
} from "lucide-react";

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
  visible: { opacity: 1, transition: { staggerChildren: 0.15 } },
};

const itemVariants = {
  hidden: { opacity: 0, y: 20 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { type: "spring", damping: 20, stiffness: 100 },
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
    <section className="relative min-h-screen flex items-center justify-center overflow-hidden bg-[#09090b] pt-20">
      {/* 🚀 تأثيرات الخلفية Enterprise Style */}
      <div className="absolute inset-0 z-0">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_50%,rgba(var(--primary-rgb),0.05),transparent_70%)]" />
        {/* خطوط الشبكة الهندسية المطورة */}
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#8080800a_1px,transparent_1px),linear-gradient(to_bottom,#8080800a_1px,transparent_1px)] bg-[size:40px_40px] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_0%,#000_70%,transparent_100%)]" />
      </div>

      {displayHero.bannerImage && (
        <div className="absolute inset-0 z-0">
          <Image
            src={displayHero.bannerImage}
            alt="Montra Lifts"
            fill
            className="object-cover opacity-10 grayscale"
            priority
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#09090b] via-transparent to-[#09090b]" />
        </div>
      )}

      <div className="container-custom relative z-20 py-20">
        <motion.div
          variants={containerVariants}
          initial="hidden"
          animate="visible"
          className="max-w-6xl mx-auto text-center"
        >
          {/* Badge */}
          <motion.div variants={itemVariants} className="mb-8">
            <span className="inline-flex items-center gap-2 py-2 px-5 rounded-full bg-white/5 border border-white/10 text-primary text-xs font-bold uppercase tracking-widest backdrop-blur-sm">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-primary"></span>
              </span>
              نعمل في كافة أنحاء الجمهورية
            </span>
          </motion.div>

          {/* العنوان الرئيسي */}
          <motion.div variants={itemVariants}>
            <h1 className="text-4xl md:text-6xl lg:text-8xl font-black text-white mb-8 leading-[1.1] tracking-tight font-arabic">
              {displayHero.slogan}
            </h1>
          </motion.div>

          <motion.p
            variants={itemVariants}
            className="text-lg md:text-xl text-slate-400 mb-12 max-w-3xl mx-auto leading-relaxed font-arabic"
          >
            {displayHero.description}
          </motion.p>

          {/* الأزرار المطابقة للهيدر */}
          <motion.div
            variants={itemVariants}
            className="flex flex-col sm:flex-row items-center justify-center gap-5 mb-24"
          >
            <a
              href={displayHero.ctaUrl}
              className="w-full sm:w-auto px-12 py-4 bg-primary text-white rounded-xl font-bold shadow-xl shadow-primary/20 flex items-center justify-center gap-3 transition-all hover:bg-primary/90 hover:-translate-y-1 active:scale-95 font-arabic"
            >
              {displayHero.ctaText}
              <ArrowLeft className="w-5 h-5" />
            </a>
            <a
              href="#services"
              className="w-full sm:w-auto px-12 py-4 bg-white/5 text-white border border-white/10 rounded-xl font-bold backdrop-blur-lg hover:bg-white/10 transition-all font-arabic"
            >
              خدمات الصيانة
            </a>
          </motion.div>

          {/* الإحصائيات - Enterprise Look */}
          <motion.div
            variants={containerVariants}
            className="grid grid-cols-2 lg:grid-cols-4 gap-4 md:gap-8"
          >
            {stats.map((stat, index) => (
              <motion.div
                key={index}
                variants={itemVariants}
                className="relative p-6 rounded-2xl bg-[#111113] border border-white/5 group hover:border-primary/30 transition-all"
              >
                <div className="absolute top-0 right-0 p-3 opacity-5 group-hover:opacity-10 transition-opacity">
                  <stat.icon className="w-12 h-12 text-white" />
                </div>
                <div className="relative z-10 text-right">
                  <div className="text-3xl md:text-4xl font-black text-white mb-1">
                    {stat.value}
                  </div>
                  <div className="text-xs md:text-sm text-slate-500 font-bold uppercase tracking-wide font-arabic">
                    {stat.label}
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
