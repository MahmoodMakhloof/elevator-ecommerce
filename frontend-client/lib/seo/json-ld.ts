/**
 * Serialise structured data for an inline `<script type="application/ld+json">`.
 *
 * Plain JSON.stringify is not safe there: a string value containing
 * "</script>" (a product name, a blog title, a guide field — all editable
 * data) closes the tag early and whatever follows runs as HTML. Escaping
 * `<`, `>` and `&` as JSON unicode escapes keeps the payload byte-for-byte
 * equivalent to a JSON parser while giving the HTML parser nothing to act on.
 * U+2028/U+2029 are escaped too, since they are line terminators to older
 * JavaScript parsers.
 */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}
