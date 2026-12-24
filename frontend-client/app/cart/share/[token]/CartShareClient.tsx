"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { AxiosError } from "axios";
import { toast } from "sonner";
import { ShoppingCart, Loader2, AlertTriangle, Link2Off, PackageCheck } from "lucide-react";
import { PageContainer } from "@/components/layout/PageContainer";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { apiClient, type CartShare } from "@/lib/api/client";
import { useCartStore } from "@/lib/store/cart.store";
import { formatCurrency } from "@/lib/utils";
import { productPath } from "@/lib/seo/site";
import type { Item } from "@/lib/types";
import { lineMode, parseMode } from "@/lib/quotes/cart-mode";
import { useV11 } from "@/lib/i18n/v11";
import { pluralAr } from "@/lib/i18n/plural";

/** v11: a shared line's section; old links have no mode (→ BUY, or QUOTE when unpriced). */
const shareMode = (line: CartShare["items"][number]) => lineMode({ price: line.price, mode: parseMode(line.mode) });

type State =
  | { kind: "loading" }
  | { kind: "ready"; share: CartShare }
  | { kind: "expired" }
  | { kind: "missing" }
  | { kind: "error" };

export default function CartShareClient({ token }: { token: string }) {
  const router = useRouter();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    let active = true;
    apiClient
      .getCartShare(token)
      .then((share) => active && setState({ kind: "ready", share }))
      .catch((err: AxiosError) => {
        if (!active) return;
        const status = err.response?.status;
        setState({ kind: status === 410 ? "expired" : status === 404 ? "missing" : "error" });
      });
    return () => {
      active = false;
    };
  }, [token]);

  const addAllAndCheckout = async (share: CartShare) => {
    setAdding(true);
    try {
      const { items: cart, addItem, updateQuantity, setLineMode } = useCartStore.getState();
      let added = 0;
      let toBuy = 0;
      for (const line of share.items) {
        try {
          const item = (await apiClient.getItem(line.itemId)) as Item;
          const mode = shareMode(line);
          // The link says "this many": opening it twice must not double the cart.
          if (cart.some((c) => c.item.id === line.itemId)) {
            updateQuantity(line.itemId, line.quantity);
            setLineMode(line.itemId, mode);
          }
          // No supplierId: the storefront never names a supplier; checkout plans them.
          else addItem(item, line.quantity, undefined, line.price, mode);
          added++;
          if (mode === "BUY") toBuy++;
        } catch {
          // A line that vanished since the page loaded is skipped; the rest still go through.
        }
      }
      if (!added) {
        toast.error("هذه القطع لم تعد متاحة. تواصل معنا على واتساب نساعدك.");
        return;
      }
      // Quote lines only: the cart, where section B sends them as one request.
      router.push(toBuy > 0 ? "/checkout" : "/cart");
    } finally {
      setAdding(false);
    }
  };

  return (
    <PageContainer>
      <div className="mx-auto max-w-3xl space-y-4" dir="rtl">
        <div>
          <h1 className="text-2xl font-bold tracking-tight md:text-3xl">سلتك الجاهزة</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            القطع التي اتفقنا عليها على واتساب بأسعار اليوم. راجعها وكمّل طلبك في خطوة واحدة.
          </p>
        </div>

        {state.kind === "loading" && (
          <div className="space-y-3">
            <Skeleton className="h-20 rounded-md" />
            <Skeleton className="h-20 rounded-md" />
            <Skeleton className="h-12 rounded-md" />
          </div>
        )}

        {(state.kind === "expired" || state.kind === "missing" || state.kind === "error") && (
          <Card>
            <CardContent className="flex flex-col items-center gap-3 p-5 text-center">
              {state.kind === "error" ? (
                <AlertTriangle className="size-10 text-muted-foreground" />
              ) : (
                <Link2Off className="size-10 text-muted-foreground" />
              )}
              <p className="font-medium">
                {state.kind === "expired"
                  ? "انتهت صلاحية هذا الرابط."
                  : state.kind === "missing"
                    ? "هذا الرابط غير موجود."
                    : "حدثت مشكلة أثناء فتح السلة. جرّب مرة أخرى بعد قليل."}
              </p>
              <p className="text-sm text-muted-foreground">
                راسلنا على واتساب ونجهّز لك رابطًا جديدًا، أو تصفّح القطع بنفسك.
              </p>
              <Button variant="outline" asChild>
                <Link href="/categories">تصفّح القطع</Link>
              </Button>
            </CardContent>
          </Card>
        )}

        {state.kind === "ready" && <ShareBody share={state.share} adding={adding} onAdd={addAllAndCheckout} />}
      </div>
    </PageContainer>
  );
}

function ShareBody({
  share,
  adding,
  onAdd,
}: {
  share: CartShare;
  adding: boolean;
  onAdd: (share: CartShare) => void;
}) {
  const v11 = useV11();
  // Checkout charges the BUY lines only; quote lines go out as a quote request.
  const total = share.items.reduce((sum, i) => (shareMode(i) === "BUY" ? sum + i.price * i.quantity : sum), 0);

  return (
    <>
      {share.droppedCount > 0 && (
        <div className="flex items-start gap-2 rounded-md border border-warning/30 bg-warning-soft p-3 text-sm">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <span>
            {`أزلنا من الرابط ${pluralAr(share.droppedCount, { one: "قطعة واحدة لم تعد متاحة", two: "قطعتين لم تعودا متاحتين", few: "قطع لم تعد متاحة", many: "قطعة لم تعد متاحة", other: "قطعة لم تعد متاحة" })} للطلب أونلاين.`}
          </span>
        </div>
      )}

      {share.items.length === 0 ? (
        <Card>
          <CardContent className="p-5 text-center text-sm text-muted-foreground">
            ولا قطعة في هذا الرابط متاحة الآن. راسلنا على واتساب لنقترح عليك بديلًا.
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="divide-y divide-border p-0">
            {share.items.map((line) => {
              const name = line.nameAr || line.name;
              return (
                <div key={line.itemId} className="flex items-center gap-4 p-4">
                  {line.image ? (
                    <img src={line.image} alt={name} className="size-16 shrink-0 rounded bg-photo object-contain" />
                  ) : (
                    <div className="size-16 shrink-0 rounded bg-muted" />
                  )}
                  <div className="min-w-0 flex-1">
                    <Link
                      href={productPath({ id: line.itemId, slug: line.slug })}
                      className="line-clamp-2 font-medium hover:underline"
                    >
                      {name}
                    </Link>
                    <p className="mt-0.5 text-sm text-muted-foreground">
                      الكمية: <span className="tabular-nums">{line.quantity}</span>
                      {shareMode(line) === "BUY" ? (
                        <>
                          {" "}× <span dir="ltr">{formatCurrency(line.price)}</span>
                        </>
                      ) : null}
                    </p>
                    {!line.inStock && (
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        غير متوفر في المخزون حاليًا — ستعرف مدة التوريد في السلة.
                      </p>
                    )}
                  </div>
                  {shareMode(line) === "BUY" ? (
                    <p className="shrink-0 font-semibold tabular-nums" dir="ltr">
                      {formatCurrency(line.price * line.quantity)}
                    </p>
                  ) : (
                    <p className="shrink-0 text-sm font-semibold text-action-text">{v11.cart.quoteTitle}</p>
                  )}
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      {share.items.length > 0 && (
        <Card>
          <CardContent className="space-y-4 p-4">
            <div className="flex items-center justify-between text-lg font-bold">
              <span>الإجمالي</span>
              <span className="tabular-nums" dir="ltr">
                {formatCurrency(total)}
              </span>
            </div>
            <p className="flex items-start gap-2 text-sm text-muted-foreground">
              <PackageCheck className="mt-0.5 size-4 shrink-0" />
              تختار الشحن وطريقة الدفع في صفحة إتمام الطلب، وتُؤكَّد الأسعار وقت الطلب.
            </p>
            <Button
              variant="electric"
              size="lg"
              className="w-full"
              disabled={adding}
              onClick={() => onAdd(share)}
            >
              {adding ? <Loader2 className="size-4 animate-spin" /> : <ShoppingCart className="size-4" />}
              أضف للسلة وكمّل الطلب
            </Button>
          </CardContent>
        </Card>
      )}
    </>
  );
}
