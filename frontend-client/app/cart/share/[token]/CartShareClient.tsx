"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { AxiosError } from "axios";
import { toast } from "react-hot-toast";
import { ShoppingCart, Loader2, AlertTriangle, Link2Off, PackageCheck } from "lucide-react";
import { PageContainer } from "@/components/layout/PageContainer";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { StickyActionBar } from "@/components/ui/sticky-action-bar";
import { ProductImagePlaceholder } from "@/components/product/ProductImagePlaceholder";
import { AR_CONTENT } from "@/lib/i18n/content-dir";
import { apiClient, type CartShare } from "@/lib/api/client";
import { useCartStore } from "@/lib/store/cart.store";
import { formatCurrency } from "@/lib/utils";
import { productPath } from "@/lib/seo/site";
import type { Item } from "@/lib/types";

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
      const { items: cart, addItem, updateQuantity } = useCartStore.getState();
      let added = 0;
      for (const line of share.items) {
        try {
          const item = (await apiClient.getItem(line.itemId)) as Item;
          // The link says "this many": opening it twice must not double the cart.
          if (cart.some((c) => c.item.id === line.itemId)) updateQuantity(line.itemId, line.quantity);
          // No supplierId: the storefront never names a supplier; checkout plans them.
          else addItem(item, line.quantity, undefined, line.price);
          added++;
        } catch {
          // A line that vanished since the page loaded is skipped; the rest still go through.
        }
      }
      if (!added) {
        toast.error("القطع دي مبقتش متاحة. كلّمنا على واتساب نساعدك.");
        return;
      }
      router.push("/checkout");
    } finally {
      setAdding(false);
    }
  };

  return (
    <PageContainer>
      {/* The WhatsApp assistant writes these links in Arabic only: keep the content RTL even in an English UI. */}
      <div className="mx-auto max-w-3xl space-y-6" {...AR_CONTENT}>
        <PageHeader
          title="سلتك الجاهزة"
          description="القطع اللي اتفقنا عليها على واتساب بأسعار النهارده. راجعها وكمّل طلبك في خطوة واحدة."
          className="mb-0 md:mb-0"
        />

        {state.kind === "loading" && (
          <div className="space-y-3" aria-busy="true">
            <Skeleton className="h-24 rounded-md" />
            <Skeleton className="h-24 rounded-md" />
            <Skeleton className="h-40 rounded-md" />
          </div>
        )}

        {(state.kind === "expired" || state.kind === "missing" || state.kind === "error") && (
          <EmptyState
            icon={state.kind === "error" ? <AlertTriangle /> : <Link2Off />}
            title={
              state.kind === "expired"
                ? "الرابط ده صلاحيته خلصت."
                : state.kind === "missing"
                  ? "الرابط ده مش موجود."
                  : "حصلت مشكلة وإحنا بنفتح السلة. جرّب تاني بعد شوية."
            }
            description="ابعتلنا على واتساب ونجهّزلك رابط جديد، أو تصفّح القطع بنفسك."
            action={
              <Button variant="outline" size="lg" asChild>
                <Link href="/categories">تصفّح القطع</Link>
              </Button>
            }
          />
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
  const total = share.items.reduce((sum, i) => sum + i.price * i.quantity, 0);

  return (
    <>
      {share.droppedCount > 0 && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-md border border-warning/30 bg-warning-soft p-4 text-small text-foreground"
        >
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" />
          <span>
            {share.droppedCount === 1
              ? "فيه قطعة من الرابط مبقتش متاحة للطلب أونلاين، فشيلناها."
              : `فيه ${share.droppedCount} قطع من الرابط مبقتش متاحة للطلب أونلاين، فشيلناها.`}
          </span>
        </div>
      )}

      {share.items.length === 0 ? (
        <EmptyState
          icon={<ShoppingCart />}
          title="ولا قطعة في الرابط ده متاحة دلوقتي."
          description="ابعتلنا على واتساب نشوفلك بديل."
        />
      ) : (
        <ul className="space-y-3">
          {share.items.map((line) => {
            const name = line.nameAr || line.name;
            return (
              <li key={line.itemId}>
                <Card className="flex items-center gap-3 p-4 sm:gap-4">
                  <div className="relative size-16 shrink-0 overflow-hidden rounded-lg border border-border bg-surface sm:size-20">
                    {line.image ? (
                      <img src={line.image} alt={name} className="h-full w-full object-cover" />
                    ) : (
                      <ProductImagePlaceholder iconClassName="h-6 w-6" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <Link
                      href={productPath({ id: line.itemId, slug: line.slug })}
                      className="line-clamp-2 text-body font-semibold leading-snug transition-colors hover:text-primary"
                    >
                      {name}
                    </Link>
                    <p className="mt-1 text-small text-muted-foreground">
                      الكمية: <span className="tabular-nums">{line.quantity}</span> ×{" "}
                      <span dir="ltr">{formatCurrency(line.price)}</span>
                    </p>
                    {!line.inStock && (
                      <p className="mt-0.5 text-caption text-muted-foreground">
                        مش في المخزون حالياً — هتعرف مدة التوريد في السلة.
                      </p>
                    )}
                  </div>
                  <p className="shrink-0 text-body font-bold tabular-nums" dir="ltr">
                    {formatCurrency(line.price * line.quantity)}
                  </p>
                </Card>
              </li>
            );
          })}
        </ul>
      )}

      {share.items.length > 0 && (
        <>
          <Card>
            <CardContent className="space-y-4 p-5 md:p-6">
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-body font-semibold">الإجمالي</span>
                <span className="text-h2 font-bold tabular-nums" dir="ltr">
                  {formatCurrency(total)}
                </span>
              </div>
              <p className="flex items-start gap-2 text-small text-muted-foreground">
                <PackageCheck className="mt-0.5 size-4 shrink-0" />
                الشحن وطريقة الدفع بتختارهم في صفحة إتمام الطلب، والأسعار بتتأكد وقت الطلب.
              </p>
              <Button
                variant="electric"
                size="xl"
                className="hidden w-full md:inline-flex"
                disabled={adding}
                onClick={() => onAdd(share)}
              >
                {adding ? <Loader2 className="animate-spin" /> : <ShoppingCart />}
                أضف للسلة وكمّل الطلب
              </Button>
            </CardContent>
          </Card>

          {/* Phones: the same action in thumb reach, with the total beside it. */}
          <StickyActionBar>
            <div className="flex min-w-0 flex-col justify-center">
              <span className="text-caption text-muted-foreground">الإجمالي</span>
              <span className="max-w-full self-start truncate text-h3 font-bold tabular-nums" dir="ltr">
                {formatCurrency(total)}
              </span>
            </div>
            <Button variant="electric" size="touch" disabled={adding} onClick={() => onAdd(share)}>
              {adding ? <Loader2 className="animate-spin" /> : <ShoppingCart />}
              كمّل الطلب
            </Button>
          </StickyActionBar>
        </>
      )}
    </>
  );
}
