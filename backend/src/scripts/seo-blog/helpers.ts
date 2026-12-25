/**
 * Small HTML builders shared by the articles, so every article renders the
 * same way and stays inside the tag whitelist of `sanitizeBlogHtml`.
 */

import { PICTURE_SIZES } from './picture-sizes';

/** Internal link. `href` must be a site path (checked by the quality spec). */
export const link = (href: string, text: string, title = text) =>
  `<a href="${href}" title="${title}">${text}</a>`;

/** Call-to-action paragraph. */
export const cta = (href: string, text: string) =>
  `<p><strong>${link(href, text)}</strong></p>`;

/** In-article illustration with a caption. `src` is a site-relative path.
 *  Self-closing `<img />` because that is what sanitize-html emits — keeps the
 *  sanitizer round-trip lossless. */
export const figure = (src: string, alt: string, caption: string) => {
  const [width, height] = PICTURE_SIZES[src.split('/').pop() ?? ''] ?? [1280, 800];
  return `<figure><img src="${src}" alt="${alt}" title="${alt}" width="${width}" height="${height}" loading="lazy" /><figcaption>${caption}</figcaption></figure>`;
};

/** FAQ section — the questions people actually type, answered directly. */
export const faq = (items: Array<[question: string, answer: string]>) =>
  [
    '<h2>أسئلة شائعة</h2>',
    ...items.map(([q, a]) => `<h3>${q}</h3>\n<p>${a}</p>`),
  ].join('\n');

/** Related reading block — keeps the blog, guides and catalogue interlinked. */
export const related = (items: Array<[href: string, text: string]>) =>
  [
    '<h2>اقرأ أيضًا</h2>',
    '<ul>',
    ...items.map(([href, text]) => `<li>${link(href, text)}</li>`),
    '</ul>',
  ].join('\n');
