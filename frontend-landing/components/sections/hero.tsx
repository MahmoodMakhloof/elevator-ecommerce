'use client';

import { motion } from 'framer-motion';
import { ArrowLeft, TrendingUp, Award, Users, Zap } from 'lucide-react';

const stats = [
  { value: '+100', label: 'مصعد تم تركيبه', icon: TrendingUp },
  { value: '+45', label: 'مشروع هندسي', icon: Award },
  { value: '+50', label: 'عميل نعتز بهم', icon: Users },
  { value: '24/7', label: 'دعم فني وطوارئ', icon: Zap },
];

export function HeroSection() {
  return (
    <section className="relative min-h-screen flex items-center justify-center overflow-hidden bg-[#121214] pt-20">
      {/* 🚀 إضاءة خلفية أقوى (ليست سوداء تماماً) */}
      <div className="absolute inset-0 z-0">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_50%,rgba(255,255,255,0.02),transparent_80%)]" />
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#ffffff05_1px,transparent_1px),linear-gradient(to_bottom,#ffffff05_1px,transparent_1px)] bg-[size:50px_50px]" />
      </div>

      <div className="container-custom relative z-20 py-20 font-arabic text-center">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
          <h1 className="text-5xl md:text-7xl font-black text-white mb-8 tracking-tight leading-tight">
            الريادة في حلول <span className="text-primary">المصاعد الذكية</span>
          </h1>
          <p className="text-slate-400 text-lg md:text-xl max-w-2xl mx-auto mb-12">
            مونترا للمصاعد: خبرة هندسية في توريد وتركيب وصيانة المصاعد الإيطالية بأعلى معايير الأمان.
          </p>

          <div className="flex flex-col sm:flex-row justify-center gap-5 mb-24">
            <a href="#contact" className="px-10 py-4 bg-primary text-white rounded-xl font-bold flex items-center justify-center gap-3 hover:bg-primary/90 transition-all">
              ابدأ مشروعك معنا <ArrowLeft className="w-5 h-5" />
            </a>
            <a href="#services" className="px-10 py-4 bg-white/5 text-white border border-white/10 rounded-xl font-bold hover:bg-white/10 transition-all">
              خدمات الصيانة
            </a>
          </div>

          {/* الإحصائيات مع الأيقونات */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 max-w-5xl mx-auto">
            {stats.map((stat, i) => (
              <div key={i} className="p-6 rounded-2xl bg-white/5 border border-white/5 flex flex-col items-center group hover:border-primary/30 transition-all">
                {/* 🚀 ظهور الأيقونات هنا */}
                <div className="mb-4 p-3 rounded-xl bg-primary/10 text-primary group-hover:scale-110 transition-transform">
                  <stat.icon className="w-6 h-6" />
                </div>
                <div className="text-3xl font-black text-white mb-1">{stat.value}</div>
                <div className="text-xs text-slate-500 font-bold uppercase">{stat.label}</div>
              </div>
            ))}
          </div>
        </motion.div>
      </div>
    </section>
  );
}