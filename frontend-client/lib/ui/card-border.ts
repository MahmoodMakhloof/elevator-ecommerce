/**
 * Does a Card's className give it a visible border colour? Then the Card
 * skips its default shadow-1: one surface treatment, never border + shadow
 * (docs/DESIGN_PREMIUM.md ق٢). Widths (border-2, border-[1.5px]), styles
 * (border-dashed), sides without a colour (border-t) and border-transparent
 * do not count.
 */
const COLOURED_BORDER =
  /(?:^|\s)!?(?:[\w-]+:)*border-(?!transparent\b|none\b|solid\b|dashed\b|dotted\b|double\b|hidden\b|collapse\b|separate\b|spacing|\d|\[\d|[trblxyse](?=\s|$)|[trblxyse]-\d|[trblxyse]-\[\d|[trblxyse]-transparent\b)[a-z[]/;

export function hasColouredBorder(className: string | undefined | null): boolean {
  return !!className && COLOURED_BORDER.test(className);
}
