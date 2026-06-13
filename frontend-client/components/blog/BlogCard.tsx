import Link from "next/link";
import type { Locale } from "@/lib/i18n";
import type { BlogPost } from "@/lib/blog/types";
import {
  postTitle,
  postExcerpt,
  categoryName,
  fullImageUrl,
  formatDate,
} from "@/lib/blog/localize";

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

  return (
    <Link
      href={`/blog/${encodeURIComponent(post.slug)}`}
      className="group flex flex-col overflow-hidden rounded-2xl border border-border bg-card transition-shadow hover:shadow-lg"
    >
      <div className={`relative w-full overflow-hidden bg-muted ${featured ? "aspect-[16/7]" : "aspect-[16/9]"}`}>
        {cover ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={cover}
            alt={title}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-muted-foreground">
            <span className="text-3xl font-bold opacity-20">Montra</span>
          </div>
        )}
        {cat && (
          <span className="absolute top-3 inline-block rounded-full bg-primary/90 px-3 py-1 text-xs font-semibold text-primary-foreground ltr:left-3 rtl:right-3">
            {cat}
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-5">
        <h3 className={`font-bold leading-snug text-foreground group-hover:text-primary ${featured ? "text-2xl" : "text-lg"}`}>
          {title}
        </h3>
        {excerpt && <p className="line-clamp-2 text-sm text-muted-foreground">{excerpt}</p>}
        <div className="mt-auto flex items-center gap-2 pt-2 text-xs text-muted-foreground">
          {post.author && <span>{post.author}</span>}
          {post.author && post.publishedAt && <span>·</span>}
          {post.publishedAt && <span>{formatDate(post.publishedAt, locale)}</span>}
        </div>
      </div>
    </Link>
  );
}
