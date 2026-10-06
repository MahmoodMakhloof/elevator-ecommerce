import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { MontraLogo } from "@/components/brand/MontraLogo";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { Locale } from "@/lib/i18n";
import type { BlogPost } from "@/lib/blog/types";
import {
  postTitle,
  postExcerpt,
  categoryName,
  fullImageUrl,
  formatDate,
} from "@/lib/blog/localize";

/**
 * Photo-first article tile; the whole card is the link. `featured` lays the
 * cover beside the text from `md` up and loads it eagerly (it sits above the fold).
 */
export function BlogCard({
  post,
  locale,
  featured = false,
}: {
  post: BlogPost;
  locale: Locale;
  featured?: boolean;
}) {
  const cover = fullImageUrl(post.coverImage);
  const title = postTitle(post, locale);
  const excerpt = postExcerpt(post, locale);
  const cat = post.category ? categoryName(post.category, locale) : null;
  const date = formatDate(post.publishedAt, locale);

  return (
    <Link
      href={`/blog/${encodeURIComponent(post.slug)}`}
      className={cn(
        "group flex h-full flex-col overflow-hidden rounded-md border border-border bg-card text-card-foreground shadow-sm outline-none transition-shadow hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring",
        featured && "md:flex-row",
      )}
    >
      <div
        className={cn(
          "relative w-full shrink-0 overflow-hidden bg-muted",
          featured ? "aspect-[16/9] md:aspect-auto md:min-h-80 md:w-3/5" : "aspect-[16/9]",
        )}
      >
        {cover ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={cover}
            alt={title}
            loading={featured ? "eager" : "lazy"}
            decoding="async"
            className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.02]"
          />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center text-muted-foreground">
            <MontraLogo variant="mono" size="lg" className="opacity-20" />
          </div>
        )}
        {cat && (
          <Badge variant="primary" className="absolute start-3 top-3 shadow-sm">
            {cat}
          </Badge>
        )}
      </div>
      <div className={cn("flex flex-1 flex-col gap-2 p-5", featured && "md:justify-center md:p-8")}>
        {featured && (
          <p className="text-caption font-semibold text-primary">
            {locale === "ar" ? "مقال مميز" : "Featured article"}
          </p>
        )}
        <h3
          className={cn(
            "line-clamp-3 text-foreground transition-colors group-hover:text-primary",
            featured ? "text-h3 md:text-h2" : "text-h3",
          )}
        >
          {title}
        </h3>
        {excerpt && (
          <p className={cn("text-small text-muted-foreground", featured ? "line-clamp-3" : "line-clamp-2")}>
            {excerpt}
          </p>
        )}
        <div className="mt-auto flex flex-wrap items-center gap-x-2 gap-y-1 pt-3 text-caption text-muted-foreground">
          {post.author && <span>{post.author}</span>}
          {post.author && date && <span aria-hidden>·</span>}
          {date && <time dateTime={post.publishedAt ?? undefined}>{date}</time>}
          <span className="ms-auto inline-flex items-center gap-1 font-semibold text-primary">
            {locale === "ar" ? "اقرأ المقال" : "Read article"}
            <ArrowLeft className="size-3.5 ltr:rotate-180" aria-hidden />
          </span>
        </div>
      </div>
    </Link>
  );
}
