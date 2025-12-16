'use client';

import { useEffect, useState } from 'react';
import { getPortfolio } from '@/lib/api';
import Image from 'next/image';
import Link from 'next/link'; // <--- 🛠️ الإصلاح 1: استيراد مكون Link
import { motion } from 'framer-motion';
import { ExternalLink, Briefcase, ArrowLeft } from 'lucide-react'; // <--- 🛠️ الإصلاح 2: استيراد ArrowLeft

interface Project {
  id: string;
  title: string;
  description: string;
  image?: string;
  completed_at?: string;
}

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

export function PortfolioSection() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchProjects = async () => {
      try {
        const data = await getPortfolio();
        if (Array.isArray(data) && data.length > 0) {
          setProjects(data.slice(0, 6));
        } else {
         // 🚀 بيانات وهمية للـ Demo/Fallback (افتراضية إذا لم يتم جلب بيانات)
         setProjects([
            { id: 'p1', title: 'برج الرواد السكني', description: 'تركيب وصيانة 4 مصاعد فائقة السرعة مع أنظمة تحكم ذكية. تم الانتهاء بنجاح وفق أعلى معايير الأمان.', image: '/images/dummy-tower.jpg', completed_at: '2023-10-15' },
            { id: 'p2', title: 'مستودعات الخليج اللوجستية', description: 'توريد وتركيب مصاعد بضائع صناعية بحمولة 5 أطنان، مقاومة للصدأ والاستخدام الشاق.', image: '/images/dummy-warehouse.jpg', completed_at: '2024-01-20' },
            { id: 'p3', title: 'فندق النخيل الفاخر', description: 'تحديث كامل لـ 6 مصاعد بانورامية وتركيب قطع غيار أصلية لضمان تجربة فاخرة للضيوف.', image: '/images/dummy-hotel.jpg', completed_at: '2023-12-01' },
         ]);
        }
      } catch (error) {
        console.error('Failed to fetch portfolio:', error);
         setProjects([]);
      } finally {
        setLoading(false);
      }
    };

    fetchProjects();
  }, []);

  if (loading) {
    // Loading state adapted for dark theme
    return (
      <section className="py-20 bg-darker-bg">
        <div className="container-custom">
           <div className="text-center mb-12">
             <div className="h-8 bg-white/10 animate-pulse rounded-lg w-48 mx-auto mb-4" />
             <div className="h-6 bg-white/10 animate-pulse rounded-lg w-80 mx-auto" />
           </div>
          <div className="grid md:grid-cols-3 lg:grid-cols-4 gap-5">
            {[1, 2, 3].map((i) => (
              <div key={i} className="rounded-3xl overflow-hidden border border-white/10 bg-white/5 shadow-xl">
                <div className="h-56 bg-white/10 animate-pulse" />
                <div className="p-6">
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

  if (!projects.length) {
    return null;
  }

  return (
    <section id="portfolio" className="py-20 bg-darker-bg font-arabic">
      <div className="container-custom">
        <motion.div
          variants={containerVariants}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.3 }}
          className="text-center mb-16"
        >
          {/* العناوين: تصميم مطابق للـ Hero */}
          <motion.p 
            variants={itemVariants}
            className="text-sm uppercase tracking-widest text-primary font-bold mb-2 inline-flex items-center gap-2"
          >
            <Briefcase className="w-4 h-4" />
            قصص نجاح
          </motion.p>
          <motion.h2 
            variants={itemVariants}
            className="text-4xl md:text-5xl lg:text-6xl font-extrabold mb-4 text-white leading-snug"
          >
            استعرض <span className="text-primary">أعمالنا</span>
          </motion.h2>
          <motion.p 
            variants={itemVariants}
            className="text-lg text-slate-400 max-w-3xl mx-auto"
          >
            اكتشف مشاريعنا الناجحة في تركيب وصيانة وتوريد قطع غيار المصاعد.
          </motion.p>
        </motion.div>

        <motion.div
          variants={containerVariants}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.2 }}
          className="grid md:grid-cols-3 lg:grid-cols-4 gap-5"
        >
          {projects.map((project, index) => (
            <motion.div
              key={project.id}
              variants={itemVariants}
              // تصميم بطاقة Glassmorphism/Glow
              className="group rounded-3xl overflow-hidden border border-white/10 bg-white/5 backdrop-blur-md shadow-2xl shadow-black/30 transition-all duration-300 hover:border-primary/40 hover:shadow-primary/20 hover:-translate-y-1 cursor-pointer"
            >
              {/* تم إصلاح استخدام Link هنا */}
              <Link href={`/portfolio/${project.id}`} className="block">
                {/* منطقة الصورة */}
                {project.image ? (
                  <div className="relative h-56 w-full bg-primary/10 overflow-hidden">
                    <Image
                      src={project.image}
                      alt={project.title}
                      fill
                      className="object-cover group-hover:scale-110 transition-transform duration-500"
                    />
                    {/* تحسين تدرج التراكب وأيقونة الرؤية */}
                    <div className="absolute inset-0 bg-gradient-to-t from-darker-bg/70 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-end justify-between p-4">
                      {/* تاريخ الانجاز */}
                      {project.completed_at && (
                        <span className="text-xs text-slate-200 font-medium bg-black/50 px-2 py-1 rounded-full backdrop-blur-sm">
                           {new Date(project.completed_at).toLocaleDateString('ar-EG', { year: 'numeric', month: 'short', day: 'numeric' })}
                        </span>
                      )}
                      {/* أيقونة التفاصيل */}
                      <div className="p-2 rounded-full bg-primary text-white shadow-xl shadow-primary/30 transform group-hover:scale-110 transition-transform duration-300">
                         <ExternalLink className="h-5 w-5" />
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="relative h-56 w-full bg-primary/10 flex items-center justify-center">
                    <Briefcase className="h-12 w-12 text-primary/30" />
                  </div>
                )}
              </Link>
              
              <div className="p-6">
                <h3 className="text-xl font-bold mb-2 text-white group-hover:text-primary transition-colors leading-snug">
                  {project.title}
                </h3>
                <p className="text-slate-400 text-sm leading-relaxed line-clamp-2">
                  {project.description}
                </p>
                {/* رابط عرض التفاصيل (كنص) */}
                {/* تم إصلاح استخدام Link هنا */}
                <Link 
                    href={`/portfolio/${project.id}`} 
                    className="mt-4 inline-flex items-center gap-2 text-primary font-bold transition-all group-hover:gap-3 text-sm"
                >
                    عرض المشروع
                    <ArrowLeft className="w-4 h-4" />
                </Link>
              </div>
            </motion.div>
          ))}
        </motion.div>
      </div>
    </section>
  );
}