"use client";

import { useEffect, useState } from "react";
import { getLiftTypes } from "@/lib/api";
import { motion } from "framer-motion";
// تم إزالة جميع الأيقونات من هنا
import { Zap } from "lucide-react"; // تم الإبقاء على Zap فقط لعنوان القسم

interface LiftType {
  id: string;
  title: string;
  description: string;
  image?: string;
}

// Variants for staggered entry animation (بقيت كما هي)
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
      type: "spring",
      stiffness: 100,
      damping: 12,
    },
  },
};

// تم إزالة قائمة fallbackIcons

export function LiftTypesSection() {
  const [liftTypes, setLiftTypes] = useState<LiftType[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchLiftTypes = async () => {
      try {
        const data = await getLiftTypes();
        setLiftTypes(Array.isArray(data) ? data : []);
      } catch (error) {
        console.error("Failed to fetch lift types:", error);
        // 🚀 بيانات وهمية للـ Demo/Fallback - تم إضافة صور وهمية هنا
        setLiftTypes([
          {
            id: "1",
            title: "المصاعد السكنية",
            description:
              "حلول متكاملة للمباني السكنية والشقق، مع التركيز على الأمان والهدوء.",
            image: "/images/dummy-residental.jpg",
          },
          {
            id: "2",
            title: "مصاعد المستشفيات",
            description:
              "مصاعد طبية متخصصة (نقالات) مع قدرة تحمل عالية وأنظمة تحكم دقيقة وسريعة.",
            image: "/images/dummy-hospital.jpg",
          },
          {
            id: "3",
            title: "مصاعد البضائع والمصانع",
            description:
              "أنظمة رفع قوية مخصصة لنقل الأحمال الثقيلة في المستودعات والمراكز اللوجستية.",
            image: "/images/dummy-cargo.jpg",
          },
          {
            id: "4",
            title: "المصاعد البانورامية",
            description:
              "تصميمات زجاجية فاخرة تعزز الجمالية وتوفر رؤية خارجية للمراكز التجارية والفنادق.",
            image: "/images/dummy-panoramic.jpg",
          },
        ]);
      } finally {
        setLoading(false);
      }
    };

    fetchLiftTypes();
  }, []);

  if (loading) {
    // شاشة التحميل (Loading state)
    return (
      <section className="py-20 bg-dark-accent">
        <div className="container-custom">
          <div className="text-center mb-12">
            <div className="h-8 bg-white/10 animate-pulse rounded-lg w-64 mx-auto mb-4" />
            <div className="h-6 bg-white/10 animate-pulse rounded-lg w-96 mx-auto" />
          </div>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-80 bg-white/5 border border-white/10 rounded-2xl shadow-xl"
              >
                <div className="h-48 bg-white/10 animate-pulse rounded-t-2xl mb-4" />
                <div className="p-4">
                  <div className="h-6 bg-white/10 animate-pulse rounded-lg w-3/4 mb-3" />
                  <div className="h-4 bg-white/10 animate-pulse rounded-lg w-full" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    );
  }

  if (!liftTypes.length) {
    return null;
  }

  return (
    <section id="lift-types" className="py-20 bg-dark-accent font-arabic">
      <div className="container-custom">
        <motion.div
          variants={containerVariants}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.3 }}
          className="text-center mb-16"
        >
          <motion.p
            variants={itemVariants}
            className="text-sm uppercase tracking-widest text-primary font-bold mb-2 inline-flex items-center gap-2"
          >
            <Zap className="w-4 h-4" />
            خبراتنا الواسعة
          </motion.p>
          <motion.h2
            variants={itemVariants}
            className="text-4xl md:text-5xl lg:text-6xl font-extrabold mb-4 text-white leading-snug"
          >
            أنواع المصاعد التي <span className="text-primary">نخدمها</span>
          </motion.h2>
          <motion.p
            variants={itemVariants}
            className="text-lg text-slate-400 max-w-3xl mx-auto"
          >
            حلول متكاملة وقطع غيار أصلية لجميع أنواع المصاعد التجارية والسكنية.
          </motion.p>
        </motion.div>

        <motion.div
          variants={containerVariants}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.2 }}
          className="grid md:grid-cols-2 lg:grid-cols-3 gap-8"
        >
          {liftTypes.map((liftType) => {
            return (
              <motion.div
                key={liftType.id}
                variants={itemVariants}
                // تصميم بطاقة Glassmorphism/Glow
                className="group relative rounded-3xl border border-white/10 bg-white/5 backdrop-blur-md shadow-2xl shadow-black/30 transition-all duration-300 hover:border-primary/40 hover:shadow-primary/20 hover:-translate-y-1 overflow-hidden flex flex-col h-full cursor-pointer"
              >
                {/* Image Area */}
                <div className="relative h-72 w-full overflow-hidden bg-primary/5">
                  {liftType.image ? (
                    // 🚀 حالة وجود الصورة
                    <img
                      src={liftType.image}
                      alt={liftType.title}
                      //  - يتم عرض الصورة الفعلية هنا
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                  ) : (
                    // 🚀 حالة عدم وجود الصورة (Fallback بدون أيقونات Lucide)
                    <div className="w-full h-full flex items-center justify-center bg-white/5 text-slate-500/50 text-xs font-bold uppercase tracking-widest">
                      صورة غير متوفرة
                    </div>
                  )}

                  {/* Overlay gradient */}
                  <div className="absolute inset-0 bg-gradient-to-t from-dark-accent/80 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                </div>

                <div className="p-6 flex-1 flex flex-col">
                  <h3 className="text-xl font-bold mb-2 text-white group-hover:text-primary transition-colors font-arabic leading-snug">
                    {liftType.title}
                  </h3>
                  <p className="text-slate-400 text-sm leading-relaxed font-arabic line-clamp-3">
                    {liftType.description || "وصف غير متوفر حاليًا"}
                  </p>
                </div>
              </motion.div>
            );
          })}
        </motion.div>
      </div>
    </section>
  );
}
