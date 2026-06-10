import { Metadata } from 'next';
import Image from 'next/image';
import { notFound } from 'next/navigation';
import { getBlogBySlug } from '@/lib/api';
import { Calendar, User, Clock, ArrowLeft, Tag, Newspaper } from 'lucide-react';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

interface BlogPostPageProps {
  params: {
    slug: string;
  };
}

export async function generateMetadata({ params }: BlogPostPageProps): Promise<Metadata> {
  try {
    const post = await getBlogBySlug(params.slug);
    return {
      title: `${post.title} | Montra Lifts Blog`,
      description: post.excerpt || post.seoDescription,
      openGraph: {
        title: post.seoTitle || post.title,
        description: post.seoDescription || post.excerpt,
        images: post.featuredImage ? [post.featuredImage] : [],
      },
    };
  } catch (error) {
    return {
      title: 'Blog Post | Montra Lifts',
    };
  }
}

export default async function BlogPostPage({ params }: BlogPostPageProps) {
  let post;
  try {
    post = await getBlogBySlug(params.slug);
  } catch (error) {
    notFound();
  }

  if (!post) {
    notFound();
  }

  const formattedDate = new Date(post.createdAt || Date.now()).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  return (
    <article className="min-h-screen bg-background pb-20 text-foreground">
      {/* Title block over media */}
      <header className="relative w-full overflow-hidden bg-ink text-ink-foreground">
        {post.featuredImage && (
          <Image
            src={post.featuredImage}
            alt={post.title}
            fill
            className="object-cover opacity-40"
            priority
          />
        )}
        <div className="blueprint-grid absolute inset-0 opacity-40" aria-hidden />
        <div
          className="absolute inset-0 bg-gradient-to-t from-ink via-ink/70 to-ink/30"
          aria-hidden
        />

        <div className="container-custom relative flex min-h-[58vh] flex-col justify-end py-12 md:py-16">
          <div className="max-w-3xl space-y-6">
            <Link
              href="/#blog"
              className="inline-flex w-fit items-center gap-2 text-sm font-medium text-ink-foreground/70 transition-colors hover:text-ink-foreground"
            >
              <ArrowLeft className="size-4 rtl:rotate-180" />
              Back to Blog
            </Link>

            {post.category && (
              <Badge variant="electric" className="gap-1.5 uppercase tracking-wide">
                <Newspaper className="size-3" />
                {post.category}
              </Badge>
            )}

            <h1 className="text-3xl font-bold leading-tight tracking-tight md:text-5xl">
              {post.title}
            </h1>

            {post.excerpt && (
              <p className="max-w-2xl text-base leading-relaxed text-ink-foreground/75 md:text-lg">
                {post.excerpt}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-ink-foreground/75">
              {post.author && (
                <div className="flex items-center gap-2">
                  <span className="flex size-7 items-center justify-center rounded-full bg-ink-foreground/10">
                    <User className="size-3.5" />
                  </span>
                  <span className="font-medium text-ink-foreground">{post.author}</span>
                </div>
              )}
              <div className="flex items-center gap-2">
                <Calendar className="size-4" />
                <span>{formattedDate}</span>
              </div>
              {post.readTime && (
                <div className="flex items-center gap-2">
                  <Clock className="size-4" />
                  <span>{post.readTime} min read</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Long-form content */}
      <div className="container-custom mt-12">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-12">
          <div className="lg:col-span-8 lg:col-start-3">
            <div
              className="prose prose-lg max-w-[68ch] dark:prose-invert
                prose-headings:font-semibold prose-headings:tracking-tight prose-headings:text-foreground
                prose-p:text-muted-foreground prose-p:leading-relaxed
                prose-li:text-muted-foreground prose-strong:text-foreground
                prose-a:text-primary prose-a:font-medium prose-a:no-underline hover:prose-a:underline
                prose-img:rounded-lg prose-img:shadow-md prose-img:border prose-img:border-border
                prose-hr:border-border
                prose-blockquote:border-s-2 prose-blockquote:border-s-primary prose-blockquote:bg-accent/60
                prose-blockquote:py-1 prose-blockquote:ps-6 prose-blockquote:pe-4 prose-blockquote:rounded-e-md
                prose-blockquote:not-italic prose-blockquote:text-foreground
                prose-code:rounded prose-code:bg-muted prose-code:px-1.5 prose-code:py-0.5
                prose-code:text-foreground prose-code:before:content-[''] prose-code:after:content-['']
                prose-pre:rounded-md prose-pre:border prose-pre:border-border prose-pre:bg-surface"
              dangerouslySetInnerHTML={{ __html: post.content }}
            />

            {/* Tags */}
            {post.tags && post.tags.length > 0 && (
              <div className="mt-12 border-t border-border pt-8">
                <h3 className="mb-4 flex items-center gap-2 text-lg font-semibold tracking-tight">
                  <Tag className="size-4 text-muted-foreground" />
                  Related Topics
                </h3>
                <div className="flex flex-wrap gap-2">
                  {post.tags.map((tag: string) => (
                    <Badge
                      key={tag}
                      variant="secondary"
                      className="px-3 py-1 text-sm"
                    >
                      #{tag}
                    </Badge>
                  ))}
                </div>
              </div>
            )}

            {/* Footer — back to blog */}
            <div className="mt-12 rounded-lg border border-border bg-card p-6 shadow-sm">
              <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <p className="text-sm font-semibold tracking-tight text-foreground">
                    Explore more from Montra
                  </p>
                  <p className="text-sm text-muted-foreground">
                    Safety insights, maintenance guides, and product updates.
                  </p>
                </div>
                <Button asChild>
                  <Link href="/blog">
                    <ArrowLeft className="size-4 rtl:rotate-180" />
                    All Articles
                  </Link>
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}
