import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  catalogueWord,
  editDistance,
  foldSounds,
  maxTypoDistance,
  meaningfulTokens,
  queryTokens,
  searchTokens,
  skeleton,
  stripArticle,
} from '../common/arabic-search.util';

/** Below this, a skeleton is too short to say two words are the same word. */
const MIN_SKELETON = 3;
/** Words past this are ignored — nobody types a paragraph into the search box. */
const MAX_QUERY_TOKENS = 8;

/**
 * A same-skeleton word only counts as the same word when the spelling is also
 * close: "ماتور" is "موتور" (one letter off) but not "متر" (meter), though
 * all three reduce to م-ت-ر. Compared against the word's prefixes so a short
 * query can still reach a longer word.
 */
function spelledAlike(folded: string, word: string, sameSkeleton: boolean): boolean {
  // Typed without its long vowels ("مكنه" for "ماكينه"): the same word however
  // many it drops. Only that direction — "موتور" is not "متر".
  if (sameSkeleton && onlyVowelsDropped(folded, word)) return true;
  const budget = Math.max(1, maxTypoDistance(folded));
  const from = Math.max(1, folded.length - budget);
  const to = Math.min(word.length, folded.length + budget);
  for (let len = from; len <= to; len++) {
    if (editDistance(folded, word.slice(0, len)) <= budget) return true;
  }
  return false;
}

const LONG_VOWELS = new Set(['ا', 'و', 'ي']);

/** True when `short` is `word` with some of its long vowels left out. */
function onlyVowelsDropped(short: string, word: string): boolean {
  if (short.length >= word.length) return false;
  let i = 0;
  for (const ch of word) {
    if (i < short.length && short[i] === ch) i++;
    else if (!LONG_VOWELS.has(ch)) return false;
  }
  return i === short.length;
}

/** Lower is better. An item's rank is its worst-matching query word. */
enum MatchRank {
  /** A name word is the query word ("باب" in "باب أتوماتيك"), or the catalogue's word for it ("واير" → "حبل"). */
  NameWord = 0,
  /** A name word starts with it ("فيرما" → "فيرماتور"). */
  NamePrefix = 1,
  /** A name word is spelt differently but sounds the same ("قلون" → "كالون"). */
  NameBySound = 2,
  /** Only the description has it. */
  Description = 3,
}

interface IndexedItem {
  id: string;
  categoryId: string | null;
  nameWords: string[];
  /** Per name word: article dropped, alike letters folded. */
  nameFolded: string[];
  nameSkeletons: string[];
  descriptionWords: string[];
}

interface SearchIndex {
  signature: string;
  items: IndexedItem[];
  /** Normalised name word → how it is spelt in the catalogue, for "did you mean". */
  vocabulary: Map<string, { surface: string; folded: string; count: number }>;
}

export interface CatalogSearchResult {
  /** Matching active item ids, best match first. */
  ids: string[];
  /** Set when nothing matched as typed and a corrected query did. */
  didYouMean?: string;
}

/**
 * Typo-tolerant search over the active catalogue.
 *
 * The catalogue is ~1,300 products, so it is indexed in memory rather than in
 * MySQL (which has no fuzzy matching to offer). The index is rebuilt only when
 * the catalogue changes, detected by item count + latest `updatedAt` — that
 * covers admin edits, Excel imports, seeders and enable/disable without any of
 * those write paths having to know this cache exists.
 */
@Injectable()
export class CatalogSearchService {
  private index: SearchIndex | null = null;
  private building: Promise<SearchIndex> | null = null;

  constructor(private prisma: PrismaService) {}

  /** `named`: only parts whose name has every word as written; no guess by sound, typo or description. */
  async search(query: string, opts: { named?: boolean } = {}): Promise<CatalogSearchResult | null> {
    const tokens = meaningfulTokens(queryTokens(query)).slice(0, MAX_QUERY_TOKENS);
    if (!tokens.length) return null;

    const index = await this.getIndex();
    if (opts.named) return { ids: this.match(index, tokens, MatchRank.NamePrefix) };
    const ids = this.match(index, tokens);
    if (ids.length) return { ids };

    const corrected = tokens.map((t) =>
      this.anyMatch(index, t) ? null : this.closestWord(index, t),
    );
    if (corrected.every((c) => c === null)) return { ids: [] };

    const correctedTokens = tokens.map((t, i) => corrected[i] ?? t);
    const correctedIds = this.match(index, correctedTokens);
    if (!correctedIds.length) return { ids: [] };
    return {
      ids: correctedIds,
      didYouMean: tokens
        .map((t, i) => (corrected[i] ? index.vocabulary.get(corrected[i]!)!.surface : t))
        .join(' '),
    };
  }

  private match(index: SearchIndex, tokens: string[], loosest: MatchRank = MatchRank.Description): string[] {
    const ranked: { id: string; rank: number; order: number; categoryId: string | null }[] = [];
    index.items.forEach((item, order) => {
      let worst: number = MatchRank.NameWord;
      for (const token of tokens) {
        const rank = this.rankToken(item, token);
        if (rank === null || rank > loosest) return;
        worst = Math.max(worst, rank);
      }
      ranked.push({ id: item.id, rank: worst, order, categoryId: item.categoryId });
    });
    // Within a rank, the category holding most of the hits leads: "مونتناري"
    // is 24 machines and 3 sheaves, so the machines are what is meant.
    const share = new Map<string | null, number>();
    for (const r of ranked) share.set(r.categoryId, (share.get(r.categoryId) ?? 0) + 1);
    return ranked
      .sort(
        (a, b) =>
          a.rank - b.rank ||
          share.get(b.categoryId)! - share.get(a.categoryId)! ||
          a.order - b.order,
      )
      .map((r) => r.id);
  }

  private rankToken(item: IndexedItem, token: string): MatchRank | null {
    const bare = stripArticle(token);
    const startsWithToken = (word: string) =>
      word.startsWith(token) || stripArticle(word).startsWith(bare);

    if (item.nameWords.some((w) => w === token || stripArticle(w) === bare)) {
      return MatchRank.NameWord;
    }
    const named = catalogueWord(token);
    if (named && item.nameWords.some((w) => w === named || stripArticle(w) === named)) return MatchRank.NameWord;
    if (item.nameWords.some(startsWithToken)) return MatchRank.NamePrefix;

    const sk = skeleton(token);
    if (sk.length >= MIN_SKELETON) {
      const folded = foldSounds(token);
      const bySound = item.nameSkeletons.some(
        (s, i) => s.startsWith(sk) && spelledAlike(folded, item.nameFolded[i], s === sk),
      );
      if (bySound) return MatchRank.NameBySound;
    }

    if (item.descriptionWords.some(startsWithToken)) return MatchRank.Description;
    return null;
  }

  private anyMatch(index: SearchIndex, token: string): boolean {
    return index.items.some((item) => this.rankToken(item, token) !== null);
  }

  /** The catalogue word this one is most likely a typo of, or null. */
  private closestWord(index: SearchIndex, token: string): string | null {
    const budget = maxTypoDistance(token);
    if (budget === 0) return null;
    const folded = foldSounds(token);

    let best: { word: string; distance: number; count: number } | null = null;
    for (const [word, entry] of index.vocabulary) {
      if (Math.abs(entry.folded.length - folded.length) > budget) continue;
      const distance = editDistance(folded, entry.folded);
      if (distance > budget) continue;
      if (
        !best ||
        distance < best.distance ||
        (distance === best.distance && entry.count > best.count)
      ) {
        best = { word, distance, count: entry.count };
      }
    }
    return best?.word ?? null;
  }

  private async getIndex(): Promise<SearchIndex> {
    const agg = await this.prisma.item.aggregate({
      _count: { _all: true },
      _max: { updatedAt: true },
    });
    const signature = `${agg._count._all}:${agg._max.updatedAt?.getTime() ?? 0}`;
    if (this.index?.signature === signature) return this.index;

    // Concurrent searches during a rebuild share one catalogue read.
    if (!this.building) {
      this.building = this.build(signature).finally(() => {
        this.building = null;
      });
    }
    this.index = await this.building;
    return this.index;
  }

  private async build(signature: string): Promise<SearchIndex> {
    const rows = await this.prisma.item.findMany({
      where: { isActive: true },
      select: {
        id: true,
        categoryId: true,
        name: true,
        nameAr: true,
        brand: true,
        description: true,
        descriptionAr: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    const vocabulary: SearchIndex['vocabulary'] = new Map();
    const items = rows.map((row) => {
      const nameSource = [row.nameAr, row.name, row.brand].filter(Boolean).join(' ');
      const nameTokens = searchTokens(nameSource);

      for (const raw of nameSource.split(/\s+/)) {
        const [word] = searchTokens(raw);
        if (!word || word.length < MIN_SKELETON || /^\d/.test(word)) continue;
        const entry = vocabulary.get(word);
        if (entry) entry.count++;
        else
          vocabulary.set(word, {
            surface: raw.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''),
            folded: foldSounds(word),
            count: 1,
          });
      }

      return {
        id: row.id,
        categoryId: row.categoryId ?? null,
        nameWords: nameTokens,
        nameFolded: nameTokens.map(foldSounds),
        nameSkeletons: nameTokens.map(skeleton),
        descriptionWords: [
          ...new Set(searchTokens([row.description, row.descriptionAr].filter(Boolean).join(' '))),
        ],
      };
    });

    return { signature, items, vocabulary };
  }
}
