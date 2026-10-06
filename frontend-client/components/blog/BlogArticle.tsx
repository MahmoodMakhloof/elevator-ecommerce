import type { Locale } from "@/lib/i18n";
import type { BlogPost } from "@/lib/blog/types";
import {
  postTitle,
  postContent,
  categoryName,
  fullImageUrl,
  formatDate,
} from "@/lib/blog/localize";

export function BlogArticle({ post, locale }: { post: BlogPost; locale: Locale }) {
  const title = postTitle(post, locale);
  const html = postContent(post, locale);
  const cover = fullImageUrl(post.coverImage);
  const cat = post.category ? categoryName(post.category, locale) : null;
  const dir = locale === "ar" ? "rtl" : "ltr";

  return (
    <article dir={dir} className="mx-auto max-w-3xl px-4 py-10">
      {cat && (
        <span className="inline-block rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
          {cat}
        </span>
      )}
      <h1 className="mt-4 text-3xl font-bold leading-tight tracking-tight text-foreground md:text-4xl">
        {title}
      </h1>
      <div className="mt-3 flex items-center gap-2 text-sm text-muted-foreground">
        {post.author && <span>{post.author}</span>}
        {post.author && post.publishedAt && <span>·</span>}
        {post.publishedAt && <span>{formatDate(post.publishedAt, locale)}</span>}
      </div>

      {cover && (
        <div className="mt-6 overflow-hidden rounded-xl">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {/* Intrinsic 16:9 reserves the box before load (no layout shift);
              h-auto keeps other aspect ratios undistorted. It is the LCP. */}
          <img
            src={cover}
            alt={title}
            width={1600}
            height={900}
            fetchPriority="high"
            className="h-auto w-full object-cover"
          />
        </div>
      )}

      <div
        className="blog-prose mt-8"
        dangerouslySetInnerHTML={{ __html: html }}
      />
    </article>
  );
}
