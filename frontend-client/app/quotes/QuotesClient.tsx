"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronLeft, FileText, Loader2, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageContainer } from "@/components/layout/PageContainer";
import { useJoinFormat } from "@/components/join/shared";
import { apiClient } from "@/lib/api/client";
import { useAuthStore } from "@/lib/store/auth.store";
import { formatDate } from "@/lib/utils";
import {
  QUOTE_STATUS_LABEL,
  quoteLink,
  readSavedQuotes,
  type MyQuoteRequest,
  type SavedQuote,
} from "@/lib/quotes/quote-request";

type Row = { key: string; href: string; reference: string; createdAt: string; status?: MyQuoteRequest["status"]; total?: number | null };

/**
 * The customer's quote requests: their account's when signed in, plus the
 * ones sent from this browser (guests keep them by link).
 */
export function QuotesClient() {
  const { L, money, locale } = useJoinFormat();
  const { user } = useAuthStore();
  const [rows, setRows] = useState<Row[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const saved: SavedQuote[] = readSavedQuotes(typeof window === "undefined" ? undefined : window.localStorage);
      let mine: MyQuoteRequest[] = [];
      if (user) {
        try {
          mine = await apiClient.getMyQuoteRequests();
        } catch {
          // Fall back to the requests saved in this browser.
        }
      }
      const seen = new Set(mine.map((q) => q.reference));
      const list: Row[] = [
        ...mine.map((q) => ({
          key: q.id,
          href: `/quote/track?id=${q.id}`,
          reference: q.reference,
          createdAt: q.createdAt,
          status: q.status,
          total: q.total,
        })),
        ...saved
          .filter((q) => !seen.has(q.reference))
          .map((q) => ({ key: q.reference, href: quoteLink(q.token), reference: q.reference, createdAt: q.createdAt })),
      ].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      if (!cancelled) setRows(list);
    })();
    return () => {
      cancelled = true;
    };
  }, [user]);

  return (
    <PageContainer>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold md:text-3xl">{L("طلبات عرض السعر", "Quote requests")}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {L("المنتجات اللي مالهاش سعر أونلاين بنسعّرها لك ونكلّمك.", "Products without an online price — we price them and call you.")}
          </p>
        </div>
        <Button variant="outline" asChild>
          <Link href="/quote/track">
            <Search className="size-4" />
            {L("دوّر برقم الطلب", "Find by reference")}
          </Link>
        </Button>
      </div>

      {rows === null ? (
        <div className="grid min-h-40 place-items-center">
          <Loader2 className="size-6 animate-spin text-muted-foreground" />
        </div>
      ) : rows.length === 0 ? (
        <EmptyState
          icon={<FileText />}
          title={L("مفيش طلبات عرض سعر", "No quote requests yet")}
          description={L(
            "لو لقيت منتج مكتوب عليه «بعرض سعر»، ضيفه للسلة وابعتها — هنكلّمك بالسعر.",
            "Found a product marked “On quote”? Add it to your cart and send it — we'll call you with a price."
          )}
          action={
            <Button asChild variant="electric">
              <Link href="/items">{L("تصفّح المنتجات", "Browse products")}</Link>
            </Button>
          }
        />
      ) : (
        <Card className="divide-y divide-border overflow-hidden">
          {rows.map((r) => (
            <Link key={r.key} href={r.href} className="flex items-center gap-4 p-4 transition-colors hover:bg-surface/60">
              <FileText className="size-5 shrink-0 text-primary" />
              <div className="min-w-0 flex-1">
                <p className="font-mono font-semibold tracking-wider" dir="ltr">
                  {r.reference}
                </p>
                <p className="text-xs text-muted-foreground">{formatDate(r.createdAt, locale)}</p>
              </div>
              <div className="text-end text-sm">
                {r.status ? <p className="font-medium">{L(QUOTE_STATUS_LABEL[r.status].ar, QUOTE_STATUS_LABEL[r.status].en)}</p> : null}
                {r.total != null ? <p className="tabular-nums text-muted-foreground">{money(r.total)}</p> : null}
              </div>
              <ChevronLeft className="size-4 shrink-0 text-muted-foreground ltr:rotate-180" />
            </Link>
          ))}
        </Card>
      )}
    </PageContainer>
  );
}
