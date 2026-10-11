/**
 * Number text as suppliers type it on an Arabic keyboard, in Western form:
 * Arabic-Indic (٠-٩) and Persian (۰-۹) digits become 0-9, the Arabic
 * decimal mark «٫» becomes "." and the thousands marks «٬» «،» become ",".
 * Mirrors the backend's spreadsheet parser so the preview and the import agree.
 */
export function toLatinDigits(text: string): string {
  return text
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/٫/g, ".")
    .replace(/[٬،]/g, ",");
}
