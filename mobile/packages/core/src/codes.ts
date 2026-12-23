/**
 * A sentence with a request's code in it («… (TN-TH7VBV) — قارن العروض»): a line may break after the
 * hyphen and leave «TN-» alone at its end, so invisible joiners keep each code in one piece. For
 * running text only; a code shown to be copied stays as it is.
 */
export function keepCodes(text: string): string {
  return text.replace(/\b[A-Z]{2,4}-(?=[A-Z0-9]{4,}\b)/g, (m) => `${m.slice(0, -1)}\u2060-\u2060`);
}
