/**
 * Public search must not reveal masked contact details: a word with 6+ digits
 * (a phone number or a fragment of one, Western or Arabic-Indic) is ignored,
 * so nobody can probe whether a hidden number appears in a description or bio.
 * Ordinary part numbers (e.g. "KM713") keep working.
 */
export function isContactProbe(word: string): boolean {
  return (word.match(/[0-9\u0660-\u0669\u06F0-\u06F9]/g)?.length ?? 0) >= 6;
}
