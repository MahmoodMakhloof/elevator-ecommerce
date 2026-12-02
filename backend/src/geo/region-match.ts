/**
 * Maps a free-text governorate ("Fayoum", "محافظة الفيوم", "El Menofia") to a
 * geo Region. Used by the region backfill (POST /admin/geo/backfill-regions)
 * and when saving addresses, so legacy `governorate` strings gain a
 * `regionId`. The migration 20261203100000_geo_unified does the same matching
 * in SQL for exact names and the aliases below.
 */

export interface RegionCandidate {
  id: string;
  countryCode: string;
  nameAr: string;
  nameEn: string;
}

/** Spellings seen in Montra data (legacy Sections seed, checkout, admin forms), by canonical nameEn. */
export const REGION_ALIASES: Record<string, Record<string, string[]>> = {
  EG: {
    Cairo: ['Al Qahirah', 'El Qahera'],
    Giza: ['El Giza', 'Al Jizah'],
    Alexandria: ['Alex', 'Al Iskandariyah', 'الاسكندرية', 'اسكندرية'],
    Qalyubia: ['Qaliubiya', 'Qalyubiya', 'Kalyoubia', 'Al Qalyubiyah'],
    Sharqia: ['Sharkia', 'Sharqiya', 'El Sharkia', 'Al Sharqia', 'Ash Sharqiyah'],
    Dakahlia: ['Dakahleya', 'Daqahlia', 'Ad Daqahliyah', 'Mansoura'],
    Gharbia: ['Gharbeya', 'Al Gharbiyah'],
    Monufia: ['Menofia', 'Menoufia', 'Minufiya', 'Al Minufiyah', 'Monofia'],
    Beheira: ['Behera', 'Buhayrah', 'El Beheira'],
    'Kafr El Sheikh': ['Kafr Elsheikh', 'Kafr el-Sheikh', 'Kafr Al Shaykh'],
    Damietta: ['Dumyat'],
    'Port Said': ['Portsaid', 'Bur Said', 'بور سعيد'],
    Ismailia: ['Ismailiya', 'Al Ismailiyah', 'الاسماعيلية'],
    Suez: ['El Suweis', 'As Suways'],
    Faiyum: ['Fayoum', 'Fayum', 'El Fayoum', 'Al Fayyum'],
    'Beni Suef': ['Bani Suef', 'Beni Sweif', 'Bani Swaif'],
    Minya: ['El Minya', 'Menia', 'Al Minya'],
    Asyut: ['Assiut', 'Asiut', 'Assiout', 'اسيوط'],
    Sohag: ['Suhag', 'Sohaj', 'Suhaj'],
    Qena: ['Kena', 'Qina'],
    Luxor: ['Al Uqsur', 'الاقصر'],
    Aswan: ['Assuan', 'اسوان'],
    'Red Sea': ['Al Bahr Al Ahmar', 'Hurghada'],
    'New Valley': ['Al Wadi Al Jadid', 'El Wadi El Gedid'],
    Matrouh: ['Matruh', 'Marsa Matrouh', 'Mersa Matruh'],
    'North Sinai': ['Shamal Sina', 'N. Sinai'],
    'South Sinai': ['Janub Sina', 'S. Sinai'],
  },
};

const ARABIC_DIACRITICS = /[ً-ٰٟـ]/g;

/**
 * Comparison key: case, hamza forms, taa marbuta, alef maqsura, "governorate"
 * words, "al/el" articles, punctuation and spaces are ignored.
 */
export function regionKey(input: string | null | undefined): string {
  if (!input) return '';
  let s = String(input)
    .toLowerCase()
    .replace(ARABIC_DIACRITICS, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/محافظ[هة]/g, ' ')
    .replace(/\bgovernorate\b|\bgov\b\.?/g, ' ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
  const words = s
    .split(/\s+/)
    .filter(Boolean)
    .filter((w) => w !== 'al' && w !== 'el' && w !== 'ال')
    .map((w) => w.replace(/^(al|el)(?=[a-z]{4,})/, '').replace(/^ال(?=\S{2,})/, ''));
  s = words.join('');
  return s;
}

/** Builds a lookup (key → region id) for one country's regions, aliases included. */
export function buildRegionIndex(regions: RegionCandidate[]): Map<string, string> {
  const index = new Map<string, string>();
  const add = (text: string, id: string) => {
    const k = regionKey(text);
    if (k && !index.has(k)) index.set(k, id);
  };
  for (const r of regions) {
    add(r.nameEn, r.id);
    add(r.nameAr, r.id);
  }
  for (const r of regions) {
    for (const alias of REGION_ALIASES[r.countryCode]?.[r.nameEn] ?? []) add(alias, r.id);
  }
  return index;
}

/** The region a governorate text names, or null (ambiguous/unknown texts stay unmatched). */
export function matchRegion(index: Map<string, string>, text: string | null | undefined): string | null {
  const k = regionKey(text);
  return k ? index.get(k) ?? null : null;
}

/** Flat alias list for SQL seeding: [countryCode, canonical nameEn, alias]. */
export function aliasRows(): Array<[string, string, string]> {
  const rows: Array<[string, string, string]> = [];
  for (const [cc, byName] of Object.entries(REGION_ALIASES)) {
    for (const [nameEn, aliases] of Object.entries(byName)) for (const a of aliases) rows.push([cc, nameEn, a]);
  }
  return rows;
}
