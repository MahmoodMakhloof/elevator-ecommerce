'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { getBlogPosts } from '@/lib/api';
import { motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, BookOpen } from 'lucide-react';

interface BlogPost {
  id: string;
  title: string;
  excerpt: string;
  slug: string;
  featuredImage?: string;
  author?: string;
  tags?: string[];
  publishedAt?: string;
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

export function BlogSection() {
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchPosts = async () => {
      try {
        const data = await getBlogPosts();
        // عرض 4-6 مقالات لتناسب تصميم الـ Grid/Scroll
        setPosts(Array.isArray(data) ? data.slice(0, 5) : []); 
      } catch (error) {
        console.error('Failed to fetch blog posts:', error);
        // Fallback dummy data for better UX during development/failure
        setPosts([
             { id: '1', title: 'أحدث تقنيات السلامة في المصاعد', excerpt: 'نظرة متعمقة على أنظمة الفرامل والتحكم الحديثة لضمان أقصى درجات الأمان.', slug: 'safety-tech', author: 'فريق مونترا', tags: ['سلامة', 'تقنية'], featuredImage: '/images/dummy-lift-part-1.jpg' },
             { id: '2', title: 'كيف تختار قطع الغيار المناسبة لمصعدك؟', excerpt: 'دليل شامل لاختيار الأجزاء الأصلية والموثوقة التي تطيل عمر المصعد.', slug: 'spare-parts-guide', author: 'م. أحمد حسن', tags: ['صيانة', 'قطع غيار'], featuredImage: '/images/dummy-lift-part-2.jpg' },
             { id: '3', title: 'التحول الرقمي في صيانة المصاعد الذكية', excerpt: 'كيف غيّر إنترنت الأشياء (IoT) أساليب الصيانة وجعلها تنبؤية.', slug: 'iot-elevators', author: 'فريق مونترا', tags: ['تكنولوجيا', 'IoT'], featuredImage: '/images/dummy-lift-part-3.jpg' },
        ]);
      } finally {
        setLoading(false);
      }
    };

    fetchPosts();
  }, []);

  // ... (Loading state remains the same for simplicity - CSS classes need adjustment)

  if (loading) {
    return (
      <section id="blog" className="py-20 bg-darker-bg">
        <div className="container-custom">
           <div className="flex items-end justify-between mb-12">
            <div>
              <p className="text-sm uppercase tracking-widest text-primary font-semibold mb-2 font-arabic">إضاءات</p>
              <h2 className="text-4xl font-extrabold text-white font-arabic">آخر المقالات</h2>
            </div>
          </div>
          <div className="overflow-x-auto pb-2">
            <div className="grid grid-flow-col auto-cols-[minmax(280px,1fr)] gap-8 min-w-full">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="p-4 rounded-3xl border border-white/10 bg-white/5 shadow-xl min-w-[280px]">
                  <div className="h-48 bg-white/10 rounded-xl animate-pulse" />
                  <div className="h-6 bg-white/10 rounded-lg mt-6 w-3/4 animate-pulse" />
                  <div className="h-4 bg-white/10 rounded-lg mt-2 w-full animate-pulse" />
                  <div className="h-10 w-32 bg-primary/20 rounded-xl mt-4 animate-pulse" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    );
  }

  if (!posts.length) {
    return null;
  }

  return (
    // 🚀 التغيير 1: إعداد الخلفية الداكنة المتوافقة
    <section id="blog" className="py-20 bg-darker-bg font-arabic">
      <div className="container-custom">
        <div className="flex flex-col sm:flex-row items-start sm:items-end justify-between mb-12">
          {/* 🚀 التغيير 2: تعريب العناوين وتصميمها بشكل جذاب */}
          <div>
            <p className="text-sm uppercase tracking-widest text-primary font-bold mb-2 inline-flex items-center gap-2">
                <BookOpen className="w-4 h-4" />
                إضاءات
            </p>
            <h2 className="text-4xl md:text-5xl font-extrabold text-white leading-snug">
                آخر <span className="text-primary">المقالات</span> والأخبار
            </h2>
          </div>
          <Link 
            href="/blog" 
            className="mt-6 sm:mt-0 px-6 py-3 bg-white/5 text-white border border-white/10 rounded-xl hover:bg-white/10 transition-all font-semibold flex items-center gap-2 group"
          >
            عرض الكل
            <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" />
          </Link>
        </div>

        <motion.div
          variants={containerVariants}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.2 }}
          className="overflow-x-auto pb-2"
        >
          <div className="grid grid-flow-col auto-cols-[minmax(300px,1fr)] gap-8 min-w-full">
            {posts.map((post) => (
              <motion.div
                key={post.id}
                variants={itemVariants}
                className="group relative rounded-3xl overflow-hidden border border-white/10 bg-white/5 backdrop-blur-md shadow-2xl shadow-black/30 transition-all duration-300 hover:border-primary/40 hover:shadow-primary/20 cursor-pointer min-w-[300px]"
              >
                <Link href={`/blog/${post.slug}`}>
                    {/* منطقة الصورة - مع تدرج للأسفل */}
                    <div className="relative h-56 w-full overflow-hidden">
                      {post.featuredImage ? (
                        <img 
                          src={post.featuredImage} 
                          alt={post.title} 
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" 
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-slate-500 bg-white/10">لا توجد صورة</div>
                      )}
                      {/* تدرج عميق لضمان وضوح النص */}
                      <div className="absolute inset-0 bg-gradient-to-t from-darker-bg/90 via-darker-bg/30 to-transparent" />
                    </div>

                    <div className="p-6">
                      {/* Display first tag if available */}
                      {post.tags && post.tags.length > 0 && (
                        <span className="inline-block py-1 px-3 rounded-full text-xs font-semibold text-primary bg-primary/10 border border-primary/20 mb-3">
                          {post.tags[0]}
                        </span>
                      )}
                      
                      <h3 className="mt-2 text-xl font-bold text-white line-clamp-2 transition-colors group-hover:text-primary">
                        {post.title}
                      </h3>
                      <p className="mt-2 text-sm text-slate-400 line-clamp-2 leading-relaxed">
                        {post.excerpt}
                      </p>
                      
                      {/* زر "اقرأ المزيد" بتصميم Glow */}
                      <span className="mt-5 inline-flex items-center gap-2 text-primary font-bold transition-all group-hover:gap-3">
                          اقرأ المزيد
                          <ArrowLeft className="w-4 h-4" />
                      </span>
                      
                      {/* Display author and publish date */}
                      <div className="text-xs text-slate-500 mt-3 border-t border-white/5 pt-3 flex items-center justify-between">
                        {post.author && (
                          <span>بقلم: {post.author}</span>
                        )}
                        {post.publishedAt && (
                          <span>{new Date(post.publishedAt).toLocaleDateString('ar-EG')}</span>
                        )}
                      </div>
                    </div>
                </Link>
              </motion.div>
            ))}
          </div>
        </motion.div>
      </div>
    </section>
  );
}