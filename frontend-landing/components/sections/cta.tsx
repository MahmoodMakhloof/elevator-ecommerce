'use client';

import { motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { getCompanySettingsByKeys } from '@/lib/api';
import { ArrowLeft, ArrowRight, Mail, Phone, Rocket, MessageCircle } from 'lucide-react';

interface CTASectionProps {
  // نحتفظ بالمتغيرات لكن نركز على تصميم "final"
  variant?: 'default' | 'dark' | 'featured' | 'final'; 
}

// Variants for staggered entry animation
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


export function CTASection({ variant = 'final' }: CTASectionProps) {
  const [settings, setSettings] = useState<Record<string, string>>({});
  useEffect(() => {
    const load = async () => {
      try {
        const res = await getCompanySettingsByKeys([
          'company.phone',
          'company.email',
          'social.whatsapp',
        ]);
        const map: Record<string, string> = {};
        res.forEach((s) => (map[s.key] = s.value ?? ''));
        setSettings(map);
      } catch {}
    };
    load();
  }, []);
  // 🚀 التغيير 1: تعريف الخلفية الدرامية لـ 'final'
  const finalBgClass = 'bg-darker-bg'; // الخلفية الأساسية الداكنة
  const finalTitle = 'خطوتك التالية نحو مستقبل المصاعد';
  const finalSubtitle = 'تواصل معنا اليوم واحصل على استشارة مجانية من خبرائنا المتخصصين في حلول المصاعد وقطع الغيار المتميزة.';

  return (
    // استخدام finalBgClass كخلفية لدمجها مع الخلفية الرئيسية للصفحة
    <section id="contact" className={`section-padding relative overflow-hidden ${finalBgClass} font-arabic`}>
      {/* 🚀 التغيير 2: تأثير التوهج (Glow Effect) حول القسم */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none z-0">
        <div className="absolute top-0 left-1/4 w-1/3 h-1/2 bg-primary/10 rounded-full blur-[100px] opacity-50" />
        <div className="absolute bottom-0 right-1/4 w-1/3 h-1/2 bg-purple-600/10 rounded-full blur-[100px] opacity-40" />
      </div>

      <div className="container-custom relative z-10">
        <motion.div
          variants={containerVariants}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.3 }}
          className="text-center max-w-5xl mx-auto"
        >
          {/* العنوان الفرعي */}
          <motion.p 
            variants={itemVariants} 
            className="text-sm uppercase tracking-widest text-primary font-bold mb-4 inline-flex items-center gap-2"
          >
            <Rocket className="w-4 h-4" />
            ابدأ اليوم
          </motion.p>

          {/* 🚀 التغيير 3: العنوان الرئيسي بتصميم Glow Text */}
          <motion.h2 
            variants={itemVariants} 
            className={`text-4xl md:text-5xl lg:text-6xl font-extrabold text-white mb-6 leading-snug tracking-tighter`}
          >
            {finalTitle}
          </motion.h2>
          
          {/* الوصف */}
          <motion.p 
            variants={itemVariants} 
            className={`text-lg md:text-xl text-slate-400 mb-10 max-w-3xl mx-auto leading-relaxed`}
          >
            {finalSubtitle}
          </motion.p>

          {/* 🚀 التغيير 4: أزرار CTA مطابقة لتصميم Hero (Glow Buttons) */}
          <motion.div 
            variants={itemVariants}
            className="flex flex-col sm:flex-row gap-5 justify-center mb-16"
          >
            {/* الزر الأساسي - ابدأ الآن / استشارة */}
            <motion.a
              href="/contact" // يمكنك تغيير هذا الرابط إلى نموذج تواصل مخصص
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              className="w-full sm:w-auto px-10 py-4 bg-primary text-white rounded-2xl font-bold shadow-2xl shadow-primary/40 flex items-center justify-center gap-3 group transition-all duration-300 hover:shadow-primary/60 transform ring-4 ring-primary/20 hover:ring-primary/40"
            >
              اطلب استشارة مجانية
              <ArrowLeft className="h-5 w-5 group-hover:-translate-x-1 transition-transform" />
            </motion.a>
            
            {/* الزر الثانوي - تصفح السوق */}
            <motion.a
              href="/marketplace"
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              className="w-full sm:w-auto px-10 py-4 bg-white/5 text-white border border-white/20 rounded-2xl font-semibold backdrop-blur-lg flex items-center justify-center gap-3 transition-all duration-300 hover:bg-white/10 hover:border-white/40"
            >
              <ArrowRight className="h-5 w-5" />
              تصفح السوق
            </motion.a>
          </motion.div>

          {/* 🚀 التغيير 5: بطاقات معلومات الاتصال (Glassmorphism Cards) */}
          <motion.div
            variants={containerVariants}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.5 }}
            className="grid sm:grid-cols-3 gap-6 max-w-4xl mx-auto"
          >
            <motion.a
              href={`mailto:${settings['company.email'] || 'info@montralifts.com'}`}
                variants={itemVariants}
                className="p-6 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-md text-right transition-all duration-300 hover:border-primary/40 hover:shadow-xl hover:shadow-primary/20 flex items-center gap-4 group cursor-pointer"
            >
                <div className="flex-shrink-0 p-3 rounded-xl bg-primary/20 text-primary border border-primary/40 shadow-inner shadow-primary/50">
                    <Mail className="h-6 w-6" />
                </div>
                <div className="text-right">
                    <p className="text-sm text-slate-400">راسلنا عبر</p>
                    <p className="text-lg text-white font-semibold transition-colors group-hover:text-primary">{settings['company.email'] || 'info@montralifts.com'}</p>
                </div>
            </motion.a>

            <motion.a
                  href={`tel:${settings['company.phone'] || '+20XXXXXXXXX'}`}
                variants={itemVariants}
                className="p-6 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-md text-right transition-all duration-300 hover:border-primary/40 hover:shadow-xl hover:shadow-primary/20 flex items-center gap-4 group cursor-pointer"
            >
                <div className="flex-shrink-0 p-3 rounded-xl bg-primary/20 text-primary border border-primary/40 shadow-inner shadow-primary/50">
                    <Phone className="h-6 w-6" />
                </div>
                <div className="text-right">
                    <p className="text-sm text-slate-400">اتصل بخبرائنا</p>
                    <p className="text-lg text-white font-semibold transition-colors group-hover:text-primary">{settings['company.phone'] || '+20 XXX XXX XXXX'}</p>
                </div>
            </motion.a>

            {settings['social.whatsapp'] && (
              <motion.a
                href={`https://wa.me/${settings['social.whatsapp'].replace(/\D/g, '')}`}
                target="_blank"
                rel="noopener noreferrer"
                variants={itemVariants}
                className="p-6 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-md text-right transition-all duration-300 hover:border-green-400/40 hover:shadow-xl hover:shadow-green-400/20 flex items-center gap-4 group cursor-pointer"
              >
                <div className="flex-shrink-0 p-3 rounded-xl bg-green-400/20 text-green-400 border border-green-400/40 shadow-inner shadow-green-400/50">
                  <MessageCircle className="h-6 w-6" />
                </div>
                <div className="text-right">
                  <p className="text-sm text-slate-400">تحدث معنا عبر</p>
                  <p className="text-lg text-white font-semibold transition-colors group-hover:text-green-400">WhatsApp</p>
                </div>
              </motion.a>
            )}
          </motion.div>
        </motion.div>
      </div>
    </section>
  );
}