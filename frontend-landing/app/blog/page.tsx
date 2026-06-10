import { Metadata } from 'next';
import Link from 'next/link';
import { getBlogPosts } from '@/lib/api';
import { ArrowLeft, BookOpen, Calendar, Newspaper, Sparkles } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';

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

function formatDate(value?: string) {
  if (!value) return null;
  try {
    return new Date(value).toLocaleDateString('ar-EG', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  } catch {
    return null;
  }
}

export default async function BlogIndexPage() {
  const posts = await loadPosts();
  const [featured, ...rest] = posts;

  return (
    <main className="min-h-screen bg-background text-foreground">
      {/* Editorial hero band */}
      <section className="relative overflow-hidden bg-ink text-ink-foreground">
        <div className="blueprint-grid absolute inset-0 opacity-60" aria-hidden />
        <div
          className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-ink"
          aria-hidden
        />
        <div className="container-custom relative py-16 md:py-24">
          <div className="flex max-w-3xl flex-col gap-5">
            <Link
              href="/#blog"
              className="inline-flex w-fit items-center gap-2 text-sm font-medium text-ink-foreground/70 transition-colors hover:text-ink-foreground"
            >
              <ArrowLeft className="size-4 rtl:rotate-180" />
              العودة إلى الرئيسية
            </Link>

            <Badge
              variant="electric"
              className="w-fit gap-1.5 uppercase tracking-widest"
            >
              <BookOpen className="size-3" />
              مدونة مونترا
            </Badge>

            <h1 className="text-4xl font-bold leading-tight tracking-tight md:text-5xl">
              آخر المقالات والأخبار
            </h1>
            <p className="max-w-2xl text-base leading-relaxed text-ink-foreground/75 md:text-lg">
              استكشف أحدث المقالات حول السلامة، الصيانة، وابتكارات المصاعد — رؤى
              هندسية مكتوبة بعناية لمشغلي وملاك المصاعد.
            </p>
          </div>
        </div>
      </section>

      <section className="container-custom py-16 md:py-20">
        {posts.length === 0 ? (
          <EmptyState
            icon={Newspaper}
            title="لا توجد مقالات حالياً"
            description="عُد لاحقاً للاطلاع على أحدث المقالات والرؤى من فريق مونترا."
          />
        ) : (
          <div className="space-y-12 md:space-y-16">
            {/* Featured lead post */}
            {featured && (
              <article className="group">
                <Link
                  href={`/blog/${featured.slug}`}
                  className="grid overflow-hidden rounded-xl border border-border bg-card shadow-sm transition-all duration-300 hover:border-border-strong hover:shadow-lg lg:grid-cols-2"
                >
                  <div className="relative aspect-[16/10] overflow-hidden bg-muted lg:aspect-auto">
                    {featured.featuredImage ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={featured.featuredImage}
                        alt={featured.title}
                        className="size-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                      />
                    ) : (
                      <div className="flex size-full items-center justify-center bg-muted text-muted-foreground">
                        <Newspaper className="size-10" />
                      </div>
                    )}
                    <div className="absolute inset-block-start-4 inset-inline-start-4">
                      <Badge variant="electric" className="gap-1.5 shadow-sm">
                        <Sparkles className="size-3" />
                        مقال مميز
                      </Badge>
                    </div>
                  </div>

                  <div className="flex flex-col justify-center gap-4 p-6 md:p-10">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <Badge variant="primary">{featured.category || 'أخبار'}</Badge>
                      {formatDate(featured.published_at) && (
                        <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                          <Calendar className="size-3.5" />
                          {formatDate(featured.published_at)}
                        </span>
                      )}
                    </div>

                    <h2 className="text-2xl font-bold leading-tight tracking-tight text-foreground transition-colors group-hover:text-primary md:text-3xl">
                      {featured.title}
                    </h2>
                    <p className="line-clamp-3 text-base leading-relaxed text-muted-foreground">
                      {featured.excerpt}
                    </p>

                    <span className="mt-2 inline-flex items-center gap-2 text-sm font-semibold text-primary transition-all group-hover:gap-3">
                      اقرأ المقال كاملاً
                      <ArrowLeft className="size-4 rtl:rotate-180" />
                    </span>
                  </div>
                </Link>
              </article>
            )}

            {/* Refined card grid */}
            {rest.length > 0 && (
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {rest.map((post) => (
                  <article
                    key={post.id}
                    className="hover-lift group overflow-hidden rounded-lg border border-border bg-card shadow-sm"
                  >
                    <Link href={`/blog/${post.slug}`} className="flex h-full flex-col">
                      <div className="relative aspect-[16/10] overflow-hidden bg-muted">
                        {post.featuredImage ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={post.featuredImage}
                            alt={post.title}
                            className="size-full object-cover transition-transform duration-500 group-hover:scale-[1.05]"
                          />
                        ) : (
                          <div className="flex size-full items-center justify-center bg-muted text-muted-foreground">
                            <Newspaper className="size-8" />
                          </div>
                        )}
                        <div className="absolute inset-block-start-3 inset-inline-start-3">
                          <Badge variant="primary" className="shadow-sm">
                            {post.category || 'أخبار'}
                          </Badge>
                        </div>
                      </div>

                      <div className="flex flex-1 flex-col gap-3 p-5">
                        {formatDate(post.published_at) && (
                          <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                            <Calendar className="size-3.5" />
                            {formatDate(post.published_at)}
                          </span>
                        )}

                        <h3 className="line-clamp-2 text-lg font-semibold leading-snug tracking-tight text-foreground transition-colors group-hover:text-primary">
                          {post.title}
                        </h3>
                        <p className="line-clamp-3 text-sm leading-relaxed text-muted-foreground">
                          {post.excerpt}
                        </p>

                        <span className="mt-auto inline-flex items-center gap-2 pt-1 text-sm font-semibold text-primary transition-all group-hover:gap-3">
                          اقرأ المزيد
                          <ArrowLeft className="size-4 rtl:rotate-180" />
                        </span>
                      </div>
                    </Link>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}
      </section>
    </main>
  );
}
