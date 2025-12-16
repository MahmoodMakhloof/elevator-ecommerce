'use client';

import { motion } from 'framer-motion';
import { CheckCircle, Award, Users, Zap, Star } from 'lucide-react'; // Added Star for section icon

// Variants for staggered entry animation (matching previous sections)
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
  hidden: { opacity: 0, y: 50, scale: 0.95 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      type: 'spring',
      stiffness: 100,
      damping: 12,
    },
  },
};


export function WhyMontraSection() {
  const reasons = [
    {
      icon: Award,
      title: 'خبرة معترف بها',
      desc: 'سنوات من العمل المباشر وسمعة قوية في السوق لضمان أعلى مستويات الجودة.',
    },
    {
      icon: Zap,
      title: 'سرعة التسليم',
      desc: 'نضمن توفير قطع الغيار والمصاعد بأسرع وقت ممكن لتجنب أي توقف لعملك.',
    },
    {
      icon: Users,
      title: 'دعم 24/7',
      desc: 'فريق متخصص جاهز لمساعدتك في أي وقت، لحل المشاكل التقنية وتوفير الاستشارة.',
    },
    {
      icon: CheckCircle,
      title: 'ضمان الجودة',
      desc: 'كل منتج يمر بفحوصات صارمة ويحمل شهادات الجودة الدولية قبل شحنه.',
    },
  ];

  return (
    // 🚀 التغيير 1: استخدام bg-darker-bg
    <section id="why-us" className="py-20 bg-darker-bg relative overflow-hidden font-arabic">
      
      {/* 🚀 التغيير 2: عناصر زخرفية داكنة متوهجة (Decorative Glow Elements) */}
      <div className="absolute top-0 left-0 w-full h-full overflow-hidden pointer-events-none">
        {/* Glow Top Right */}
        <div className="absolute -top-40 -right-40 w-[500px] h-[500px] bg-primary/5 rounded-full blur-3xl opacity-70" />
        {/* Glow Bottom Left */}
        <div className="absolute -bottom-40 -left-40 w-[500px] h-[500px] bg-blue-600/5 rounded-full blur-3xl opacity-50" />
      </div>

      <div className="container-custom relative z-10">
        <motion.div
          variants={containerVariants}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.3 }}
          className="text-center mb-16"
        >
          {/* 🚀 العناوين: تصميم مطابق للـ Hero */}
          <motion.p 
             variants={itemVariants}
             className="text-sm uppercase tracking-widest text-primary font-bold mb-2 inline-flex items-center gap-2"
          >
             <Star className="w-4 h-4" />
             لماذا مونترا
          </motion.p>
          <motion.h2 
            variants={itemVariants}
            className="text-4xl md:text-5xl lg:text-6xl font-extrabold text-white mb-4 leading-snug"
          >
            ما الذي <span className="text-primary">يميزنا</span>
          </motion.h2>
          <motion.p
             variants={itemVariants}
             className="text-lg text-slate-400 max-w-3xl mx-auto"
          >
             نحن لا نقدم خدمات فحسب، بل نبني شراكات طويلة الأمد قائمة على الثقة والجودة.
          </motion.p>
        </motion.div>

        <motion.div
          variants={containerVariants}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.2 }}
          className="grid md:grid-cols-2 lg:grid-cols-4 gap-8"
        >
          {reasons.map((reason, idx) => {
            const Icon = reason.icon;
            return (
              <motion.div
                key={idx}
                variants={itemVariants}
                // 🚀 التغيير 3: تصميم بطاقة Glassmorphism/Glow
                className="p-8 rounded-3xl border border-white/10 bg-white/5 backdrop-blur-md shadow-2xl shadow-black/30 transition-all duration-300 group hover:border-primary/40 hover:shadow-primary/20 hover:-translate-y-1 h-full flex flex-col"
              >
                {/* 🚀 التغيير 4: تصميم الأيقونة المتوهجة (Icon Glow) */}
                <div className="w-14 h-14 rounded-xl bg-primary/20 flex items-center justify-center text-primary mb-6 border border-primary/40 shadow-xl shadow-primary/20 group-hover:bg-primary group-hover:text-white group-hover:shadow-primary/60 transition-all duration-300">
                  <Icon className="h-7 w-7" />
                </div>
                
                {/* 🚀 تغيير لون النص */}
                <h3 className="font-bold text-xl text-white mb-3 font-arabic">
                    {reason.title}
                </h3>
                <p className="text-slate-400 leading-relaxed font-arabic text-sm">
                    {reason.desc}
                </p>
              </motion.div>
            );
          })}
        </motion.div>
      </div>
    </section>
  );
}