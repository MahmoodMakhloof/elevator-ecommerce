import type { Locale } from "@/lib/i18n";
import type { BlogPost } from "@/lib/blog/types";
import { postTitle, postExcerpt, fullImageUrl } from "@/lib/blog/localize";
import { serializeJsonLd } from "@/lib/seo/json-ld";
import { SITE_URL } from "@/lib/seo/site";

const SITE = SITE_URL;

export function BlogJsonLd({ post, locale }: { post: BlogPost; locale: Locale }) {
  const url = `${SITE}/blog/${encodeURIComponent(post.slug)}`;
  const title = postTitle(post, locale);
  const description = postExcerpt(post, locale) || title;
  const image = fullImageUrl(post.coverImage, { absolute: true });

  const json = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: title,
    description,
    inLanguage: locale,
    ...(image ? { image: [image] } : {}),
    ...(post.publishedAt ? { datePublished: post.publishedAt } : {}),
    dateModified: post.updatedAt,
    // Articles are signed by the team, not by a person.
    author: { "@type": "Organization", name: post.author || "فريق مونترا", url: `${SITE}/about` },
    publisher: {
      "@type": "Organization",
      name: "مونترا",
      alternateName: "Montra",
      url: SITE,
      logo: { "@type": "ImageObject", url: `${SITE}/montra-logo.svg` },
    },
    mainEntityOfPage: url,
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(json) }}
    />
  );
}
