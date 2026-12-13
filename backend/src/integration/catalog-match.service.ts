import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CatalogSearchService } from '../client-items/catalog-search.service';
import { normalizePartNumber, partKeyContains, partNumberWhere } from '../items/part-number.util';
import { normalizeSearchText } from '../common/arabic-search.util';
import { MatchLineDto } from './dto/integration.dto';

export type MatchReason = 'MPN_EXACT' | 'OEM_EXACT' | 'NAME_FUZZY';

export interface MatchCandidate {
  itemId: string;
  slug: string | null;
  name: string;
  nameAr: string | null;
  brand: string | null;
  mpn: string | null;
  category: { id: string; name: string; nameAr: string | null } | null;
  image: string | null;
  /** 0..1. Exact part number ≥ 0.9; fuzzy name ≤ 0.7. */
  confidence: number;
  reason: MatchReason;
  /** Fuzzy only: the query was auto-corrected to find this. */
  corrected?: boolean;
}

export interface MatchResult {
  ref: string | null;
  matches: MatchCandidate[];
}

const ITEM_SELECT = {
  id: true,
  slug: true,
  name: true,
  nameAr: true,
  brand: true,
  mpn: true,
  oemPartNumbers: true,
  partSearchKey: true,
  images: true,
  category: { select: { id: true, name: true, nameAr: true } },
} as const;

const same = (a?: string | null, b?: string | null) => !!a && !!b && normalizeSearchText(a) === normalizeSearchText(b);

/**
 * Catalogue matching for integration clients (Stage 3a, E3/E4).
 *
 * Ranking: an exact manufacturer part number is the strongest evidence
 * (MPN 0.98, OEM 0.90; the brand agreeing lifts it, contradicting it lowers it:
 * the same number can exist under two makers). A name that only fuzzy-matches the
 * Arabic-aware catalogue search is capped at 0.7 and falls with its rank.
 * Output is allow-listed: catalogue facts only, never a supplier, price or stock.
 */
@Injectable()
export class CatalogMatchService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly search: CatalogSearchService,
  ) {}

  async matchBatch(lines: MatchLineDto[], limit = 3): Promise<MatchResult[]> {
    const results: MatchResult[] = [];
    for (const line of lines) results.push({ ref: line.ref ?? null, matches: await this.matchOne(line, limit) });
    return results;
  }

  private async matchOne(line: MatchLineDto, limit: number): Promise<MatchCandidate[]> {
    const out: MatchCandidate[] = [];
    const seen = new Set<string>();
    const push = (c: MatchCandidate) => {
      if (seen.has(c.itemId)) return;
      seen.add(c.itemId);
      out.push(c);
    };

    const key = normalizePartNumber(line.partNumber);
    const where = partNumberWhere(line.partNumber);
    if (where) {
      const rows = await this.prisma.item.findMany({ where: { isActive: true, ...where }, select: ITEM_SELECT, take: 10 });
      for (const row of rows) {
        const isMpn = normalizePartNumber(row.mpn) === key;
        if (!isMpn && !partKeyContains(row.partSearchKey, key)) continue;
        let confidence = isMpn ? 0.98 : 0.9;
        if (line.brand && row.brand) confidence += same(line.brand, row.brand) ? (isMpn ? 0.01 : 0.05) : -0.15;
        push(this.card(row, Math.min(1, Math.round(confidence * 100) / 100), isMpn ? 'MPN_EXACT' : 'OEM_EXACT'));
      }
    }

    // A name is the fallback, and also fills the list when the part number found fewer than `limit`.
    const text = [line.name, out.length ? null : line.partNumber].filter(Boolean).join(' ').trim();
    if (text && out.length < limit) {
      const found = await this.search.search(text);
      const ids = (found?.ids ?? []).filter((id) => !seen.has(id)).slice(0, limit * 2);
      if (ids.length) {
        const rows = await this.prisma.item.findMany({ where: { id: { in: ids }, isActive: true }, select: ITEM_SELECT });
        const byId = new Map(rows.map((r) => [r.id, r]));
        let rank = 0;
        for (const id of ids) {
          const row = byId.get(id);
          if (!row) continue;
          let confidence = Math.max(0.15, 0.6 - 0.1 * rank) - (found?.didYouMean ? 0.1 : 0);
          if (line.brand && row.brand && same(line.brand, row.brand)) confidence += 0.1;
          const card = this.card(row, Math.min(0.7, Math.max(0.05, Math.round(confidence * 100) / 100)), 'NAME_FUZZY');
          if (found?.didYouMean) card.corrected = true;
          push(card);
          rank++;
        }
      }
    }
    return out.sort((a, b) => b.confidence - a.confidence).slice(0, limit);
  }

  private card(row: { id: string; slug: string | null; name: string; nameAr: string | null; brand: string | null; mpn: string | null; images: unknown; category: { id: string; name: string; nameAr: string | null } | null }, confidence: number, reason: MatchReason): MatchCandidate {
    const images = Array.isArray(row.images) ? (row.images as unknown[]).filter((u): u is string => typeof u === 'string') : [];
    return {
      itemId: row.id,
      slug: row.slug,
      name: row.name,
      nameAr: row.nameAr,
      brand: row.brand,
      mpn: row.mpn,
      category: row.category,
      image: images[0] ?? null,
      confidence,
      reason,
    };
  }
}
