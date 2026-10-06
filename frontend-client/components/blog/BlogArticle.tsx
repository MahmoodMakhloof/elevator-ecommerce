import { Badge } from "@/components/ui/badge";
import { AR_CONTENT, EN_CONTENT } from "@/lib/i18n/content-dir";
import type { Locale } from "@/lib/i18n";
import type { BlogPost } from "@/lib/blog/types";
import {
  postTitle,
  postContent,
  categoryName,
  fullImageUrl,
  formatDate,
} from "@/lib/blog/localize";

/** Editorial detail: title block, cover, then the body at a 68ch reading measure. */
export function BlogArticle({ post, locale }: { post: BlogPost; locale: Locale }) {
  const title = postTitle(post, locale);
  const html = postContent(post, locale);
  const cover = fullImageUrl(post.coverImage);
  const cat = post.category ? categoryName(post.category, locale) : null;
  const date = formatDate(post.publishedAt, locale);
  const contentDir =
    locale === "ar" && post.contentAr && post.contentAr.trim() !== "" ? AR_CONTENT : EN_CONTENT;

  return (
    // The body is authored HTML: label it by the language actually rendered,
    // so Arabic stays RTL in English UI mode and an English fallback isn't marked ar.
    <article
      {...contentDir}
      className="container px-4 pb-14 pt-4 sm:px-6 md:pb-20 md:pt-6 lg:px-8">
      <header className="mx-auto max-w-[68ch]">
        {cat && <Badge variant="default">{cat}</Badge>}
        <h1 className="mt-4 text-h1 text-foreground">{title}</h1>
        <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-small text-muted-foreground">
          {post.author && <span>{post.author}</span>}
          {post.author && date && <span aria-hidden>·</span>}
          {date && <time dateTime={post.publishedAt ?? undefined}>{date}</time>}
        </div>
      </header>

      {cover && (
        <div className="mx-auto mt-6 max-w-4xl overflow-hidden rounded-lg bg-muted md:mt-8">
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

      <div className="mx-auto mt-8 max-w-[68ch] md:mt-10">
        <div className="blog-prose" dangerouslySetInnerHTML={{ __html: html }} />
      </div>
    </article>
  );
}
