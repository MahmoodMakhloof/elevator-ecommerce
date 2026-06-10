"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { getBlogPosts } from "@/lib/api";
import { motion } from "framer-motion";
import { ArrowLeft, BookOpen, ImageOff, User } from "lucide-react";
import { useI18n } from "@/lib/i18n/context";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  MarketingSection,
  Eyebrow,
  SkeletonBlock,
  revealContainer,
  revealItem,
} from "./_marketing-kit";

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

export function BlogSection() {
  const { t, locale } = useI18n();
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchPosts = async () => {
      try {
        const data = await getBlogPosts();
        // عرض 4-6 مقالات لتناسب تصميم الـ Grid/Scroll
        setPosts(Array.isArray(data) ? data.slice(0, 5) : []);
      } catch (error) {
        console.error("Failed to fetch blog posts:", error);
        // Fallback dummy data for better UX during development/failure
        setPosts([
          {
            id: "1",
            title: "أحدث تقنيات السلامة في المصاعد",
            excerpt:
              "نظرة متعمقة على أنظمة الفرامل والتحكم الحديثة لضمان أقصى درجات الأمان.",
            slug: "safety-tech",
            author: "فريق مونترا",
            tags: ["سلامة", "تقنية"],
            featuredImage: "/images/dummy-lift-part-1.jpg",
          },
          {
            id: "2",
            title: "كيف تختار قطع الغيار المناسبة لمصعدك؟",
            excerpt:
              "دليل شامل لاختيار الأجزاء الأصلية والموثوقة التي تطيل عمر المصعد.",
            slug: "spare-parts-guide",
            author: "م. أحمد حسن",
            tags: ["صيانة", "قطع غيار"],
            featuredImage: "/images/dummy-lift-part-2.jpg",
          },
          {
            id: "3",
            title: "التحول الرقمي في صيانة المصاعد الذكية",
            excerpt:
              "كيف غيّر إنترنت الأشياء (IoT) أساليب الصيانة وجعلها تنبؤية.",
            slug: "iot-elevators",
            author: "فريق مونترا",
            tags: ["تكنولوجيا", "IoT"],
            featuredImage: "/images/dummy-lift-part-3.jpg",
          },
        ]);
      } finally {
        setLoading(false);
      }
    };

    fetchPosts();
  }, []);

  if (loading) {
    return (
      <MarketingSection id="blog" tone="background">
        <div className="container-custom">
          <div className="mb-12 flex flex-col gap-3">
            <SkeletonBlock className="h-7 w-28 rounded-full" />
            <SkeletonBlock className="h-10 w-72" />
          </div>
          <div className="scrollbar-hide overflow-x-auto pb-2">
            <div className="grid min-w-full auto-cols-[minmax(300px,1fr)] grid-flow-col gap-6">
              {[1, 2, 3, 4].map((i) => (
                <div
                  key={i}
                  className="min-w-[300px] overflow-hidden rounded-lg border border-border bg-card shadow-sm"
                >
                  <SkeletonBlock className="h-52 w-full rounded-none" />
                  <div className="p-6">
                    <SkeletonBlock className="mb-3 h-6 w-3/4" />
                    <SkeletonBlock className="h-4 w-full" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </MarketingSection>
    );
  }

  if (!posts.length) {
    return null;
  }

  const dateLocale = locale === "ar" ? "ar-EG" : "en-US";
  const byLabel = locale === "ar" ? "بقلم" : "By";

  return (
    <MarketingSection id="blog" tone="background">
      <div className="container-custom">
        <div className="mb-12 flex flex-col items-start justify-between gap-6 sm:flex-row sm:items-end">
          <div className="flex flex-col gap-3">
            <Eyebrow icon={BookOpen}>{t.blog.badge}</Eyebrow>
            <h2 className="text-3xl font-bold tracking-tight text-foreground md:text-4xl">
              {t.blog.title}{" "}
              <span className="text-electric">{t.blog.titleHighlight}</span>{" "}
              {t.blog.titleSuffix}
            </h2>
          </div>
          <Button asChild variant="outline" className="group shrink-0">
            <Link href="/blog">
              {t.blog.viewAllPosts}
              <ArrowLeft className="size-4 transition-transform group-hover:-translate-x-1 rtl:rotate-180 rtl:group-hover:translate-x-1" />
            </Link>
          </Button>
        </div>

        <motion.div
          variants={revealContainer}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.15 }}
          className="scrollbar-hide overflow-x-auto pb-2"
        >
          <div className="grid min-w-full auto-cols-[minmax(300px,1fr)] grid-flow-col gap-6">
            {posts.map((post) => (
              <motion.article
                key={post.id}
                variants={revealItem}
                className="hover-lift group flex min-w-[300px] flex-col overflow-hidden rounded-lg border border-border bg-card shadow-sm"
              >
                <Link href={`/blog/${post.slug}`} className="flex h-full flex-col">
                  <div className="relative h-52 w-full overflow-hidden bg-surface">
                    {post.featuredImage ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={post.featuredImage}
                        alt={post.title}
                        className="size-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex size-full items-center justify-center bg-engineered-grid text-muted-foreground">
                        <ImageOff className="size-7" />
                      </div>
                    )}
                    {post.tags && post.tags.length > 0 && (
                      <div className="absolute bottom-3 start-3">
                        <Badge variant="electric">{post.tags[0]}</Badge>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-1 flex-col p-6">
                    <h3 className="line-clamp-2 text-lg font-semibold leading-snug tracking-tight text-card-foreground transition-colors group-hover:text-primary">
                      {post.title}
                    </h3>
                    <p className="mt-2 line-clamp-2 flex-grow text-sm leading-relaxed text-muted-foreground">
                      {post.excerpt}
                    </p>

                    <span className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-primary transition-all group-hover:gap-3">
                      {t.blog.readMore}
                      <ArrowLeft className="size-4 rtl:rotate-180" />
                    </span>

                    {(post.author || post.publishedAt) && (
                      <div className="mt-4 flex items-center justify-between border-t border-border pt-4 text-xs text-muted-foreground">
                        {post.author && (
                          <span className="inline-flex items-center gap-1.5">
                            <User className="size-3" />
                            {byLabel}: {post.author}
                          </span>
                        )}
                        {post.publishedAt && (
                          <span>
                            {new Date(post.publishedAt).toLocaleDateString(
                              dateLocale
                            )}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </Link>
              </motion.article>
            ))}
          </div>
        </motion.div>
      </div>
    </MarketingSection>
  );
}
