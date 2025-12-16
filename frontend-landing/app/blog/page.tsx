import { Metadata } from 'next';
import Link from 'next/link';
import { getBlogPosts } from '@/lib/api';
import { ArrowLeft, BookOpen, Calendar } from 'lucide-react';

interface BlogPost {
  id: string;
  title: string;
  excerpt: string;
  slug: string;
  featuredImage?: string;
  category?: string;
  published_at?: string;
}

export const metadata: Metadata = {
  title: 'Blog | Montra Lifts',
  description: 'Latest articles, safety insights, and product updates from Montra Lifts.',
};

// Avoid CDN-stale HTML and keep content dark from first paint
export const dynamic = 'force-dynamic';
export const revalidate = 0;

async function loadPosts(): Promise<BlogPost[]> {
  try {
    const data = await getBlogPosts();
    return Array.isArray(data) ? data : [];
  } catch (error) {
    // Fallback to a small set so the page never 404s and stays populated
    return [
      {
        id: '1',
        title: 'أحدث تقنيات السلامة في المصاعد',
        excerpt: 'نظرة متعمقة على أنظمة الفرامل والتحكم الحديثة لضمان أقصى درجات الأمان.',
        slug: 'safety-tech',
        category: 'سلامة',
        featuredImage: '/images/dummy-lift-part-1.jpg',
        published_at: new Date().toISOString(),
      },
      {
        id: '2',
        title: 'كيف تختار قطع الغيار المناسبة لمصعدك؟',
        excerpt: 'دليل شامل لاختيار الأجزاء الأصلية والموثوقة التي تطيل عمر المصعد.',
        slug: 'spare-parts-guide',
        category: 'صيانة',
        featuredImage: '/images/dummy-lift-part-2.jpg',
        published_at: new Date().toISOString(),
      },
    ];
  }
}

export default async function BlogIndexPage() {
  const posts = await loadPosts();

  return (
    <main
      className="min-h-screen bg-darker-bg text-foreground"
      style={{ backgroundColor: '#09090b', color: '#e5e7eb' }}
    >
      <section className="py-16">
        <div className="container-custom space-y-10">
          <div className="flex flex-col gap-4">
            <Link
              href="/#blog"
              className="inline-flex items-center gap-2 text-sm text-primary hover:text-primary/80 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              العودة إلى الرئيسية
            </Link>
            <div className="flex items-center gap-3 text-primary font-semibold uppercase tracking-widest">
              <BookOpen className="w-5 h-5" />
              <span>مدونة مونترا</span>
            </div>
            <h1 className="text-4xl md:text-5xl font-bold text-white">
              آخر المقالات والأخبار
            </h1>
            <p className="text-muted-foreground max-w-3xl">
              استكشف أحدث المقالات حول السلامة، الصيانة، وابتكارات المصاعد.
            </p>
          </div>

          {posts.length === 0 ? (
            <div className="rounded-2xl border border-white/10 bg-white/5 p-8 text-center">
              <p className="text-lg text-muted-foreground">
                لا توجد مقالات حالياً، عد لاحقاً.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
              {posts.map((post) => (
                <article
                  key={post.id}
                  className="group relative overflow-hidden rounded-3xl border border-white/10 bg-white/5 backdrop-blur-md shadow-2xl shadow-black/30 transition-all duration-300 hover:border-primary/40 hover:shadow-primary/20"
                >
                  <Link href={`/blog/${post.slug}`}>
                    <div className="relative h-56 w-full overflow-hidden">
                      {post.featuredImage ? (
                        <img
                          src={post.featuredImage}
                          alt={post.title}
                          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center bg-white/10 text-slate-500">
                          لا توجد صورة
                        </div>
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-darker-bg/90 via-darker-bg/30 to-transparent" />
                    </div>

                    <div className="p-6 space-y-3">
                      <div className="flex items-center gap-2 text-xs text-slate-300">
                        <span className="rounded-full bg-primary/10 px-3 py-1 font-semibold text-primary">
                          {post.category || 'أخبار'}
                        </span>
                        {post.published_at && (
                          <span className="inline-flex items-center gap-1 text-slate-400">
                            <Calendar className="h-4 w-4" />
                            {new Date(post.published_at).toLocaleDateString('ar-EG')}
                          </span>
                        )}
                      </div>

                      <h2 className="text-xl font-bold text-white line-clamp-2 group-hover:text-primary">
                        {post.title}
                      </h2>
                      <p className="text-sm text-slate-400 line-clamp-3 leading-relaxed">
                        {post.excerpt}
                      </p>

                      <div className="pt-4 text-primary font-bold inline-flex items-center gap-2 group-hover:gap-3 transition-all">
                        اقرأ المزيد
                        <ArrowLeft className="w-4 h-4" />
                      </div>
                    </div>
                  </Link>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
