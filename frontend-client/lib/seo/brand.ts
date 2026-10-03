/** Below this many products a brand page is thin: shown, but not indexed or in the sitemap. */
export const MIN_INDEXABLE_PRODUCTS = 3;

const COUNTRY_AR: Record<string, string> = {
  Italy: "إيطاليا",
  Spain: "إسبانيا",
  Japan: "اليابان",
  France: "فرنسا",
  "South Korea": "كوريا الجنوبية",
  Korea: "كوريا الجنوبية",
  China: "الصين",
  Germany: "ألمانيا",
  Switzerland: "سويسرا",
  Netherlands: "هولندا",
  Turkey: "تركيا",
  Egypt: "مصر",
};

export function countryAr(country: string): string {
  return COUNTRY_AR[country] ?? country;
}
