import type { Locale } from "@/lib/i18n";
import type { BlogPost } from "@/lib/blog/types";
import {
  postTitle,
  postContent,
  categoryName,
  fullImageUrl,
  formatDate,
} from "@/lib/blog/localize";

export function BlogArticle({
  post,
  locale,
  extra,
}: {
  post: BlogPost;
  locale: Locale;
  /** Live block shown after the opening paragraph (see article-extras). */
  extra?: React.ReactNode;
}) {
  const title = postTitle(post, locale);
  const html = postContent(post, locale);
  const cover = fullImageUrl(post.coverImage);
  const cat = post.category ? categoryName(post.category, locale) : null;
  const dir = locale === "ar" ? "rtl" : "ltr";
  // The opening ends where the first section starts; without an extra block
  // the body stays one piece.
  const cut = extra ? html.indexOf("<h2") : -1;
  const [intro, body] = cut > 0 ? [html.slice(0, cut), html.slice(cut)] : ["", html];

  return (
    <article dir={dir} className="mx-auto max-w-3xl px-4 py-7">
      {cat && (
        <span className="inline-block rounded-md bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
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

      {intro && <div className="blog-prose mt-8" dangerouslySetInnerHTML={{ __html: intro }} />}
      {extra && <div className="mt-6">{extra}</div>}
      <div className="blog-prose mt-8" dangerouslySetInnerHTML={{ __html: body }} />
    </article>
  );
}
