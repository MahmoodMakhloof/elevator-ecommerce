"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { apiClient } from "@/lib/api/client";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { PageHeader } from "@/components/ui/page-header";
import { ErrorState } from "@/components/ui/error-state";
import { StickyActionBar } from "@/components/ui/sticky-action-bar";
import { PageContainer } from "@/components/layout/PageContainer";
import { KindOption } from "@/components/returns/KindOption";
import { ReturnItemCard } from "@/components/returns/ReturnItemCard";
import { ReturnFlowSteps } from "@/components/returns/ReturnFlowSteps";
import { ReturnStepCard } from "@/components/returns/ReturnStepCard";
import { ReturnSummaryCard } from "@/components/returns/ReturnSummaryCard";
import type { LineState, ReturnKind } from "@/components/returns/types";
import { useI18n } from "@/lib/i18n";
import { toast } from "sonner";
import {
  ArrowRight,
  Loader2,
  AlertCircle,
  Package,
  RotateCcw,
  Info,
  ShieldCheck,
  Repeat,
  Wallet,
} from "lucide-react";

/**
 * Turns a backend rejection into plain Egyptian Arabic. The API answers in
 * English (and sometimes with an array of validation strings), which is not
 * something a storefront customer should ever read.
 */
function friendlyError(error: any, locale: string): string {
  const raw = error?.response?.data?.message;
  const message = Array.isArray(raw) ? raw.join(" • ") : typeof raw === "string" ? raw : "";
  const ar = (text: string, fallback: string) => (locale === "ar" ? text : fallback);

  if (/delivered orders/i.test(message))
    return ar("لا يمكن طلب الإرجاع إلا بعد تسليم الطلب.", "Returns are only possible after the order is delivered.");
  if (/paid orders/i.test(message))
    return ar("لا يمكن طلب الإرجاع إلا للطلبات المدفوعة.", "Returns are only possible for paid orders.");
  if (/Return window has expired/i.test(message))
    return ar("انتهت مهلة الإرجاع المسموح بها لهذا الطلب.", "The return window for this order has expired.");
  if (/exceeds remaining returnable quantity/i.test(message))
    return ar(
      "الكمية اللي اخترتها أكبر من الكمية المتاحة للإرجاع (يمكن يكون فيه طلب إرجاع سابق على نفس الصنف).",
      "The quantity you chose is more than what is still returnable (an earlier request may already cover it)."
    );
  if (/does not belong to you/i.test(message))
    return ar("الطلب ده مش مسجّل باسمك.", "This order is not yours.");
  if (/Exchange quantity is required/i.test(message))
    return ar("لازم تحدد كمية الصنف البديل.", "A replacement quantity is required.");
  if (/no subOrders|not associated with any SubOrder/i.test(message))
    return ar(
      "مش قادرين نحدد المورد المسؤول عن الصنف ده. كلّم خدمة العملاء من فضلك.",
      "We couldn't identify the supplier for this item. Please contact support."
    );
  if (/Replacement item .* not found|not available/i.test(message))
    return ar("الصنف البديل اللي اخترته مش متاح دلوقتي.", "The replacement you picked is not available.");
  return ar("حصلت مشكلة أثناء إرسال الطلب. حاول تاني من فضلك.", "Something went wrong while submitting. Please try again.");
}

export default function CreateReturnPage() {
  const params = useParams<{ orderId: string }>();
  const router = useRouter();
  const { t, locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);

  const [order, setOrder] = useState<any>(null);
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [reason, setReason] = useState("");
  const [returnKind, setReturnKind] = useState<ReturnKind | "">("");
  const [selectedItems, setSelectedItems] = useState<Record<string, LineState>>({});

  const loadOrder = async () => {
    setLoading(true);
    try {
      const orderData = await apiClient.getOrder(params.orderId);
      setOrder(orderData);

      const orderItems = orderData.items || orderData.orderItems || [];
      setItems(orderItems);

      // Initialize selected items
      const initial: Record<string, LineState> = {};
      orderItems.forEach((item: any) => {
        initial[item.id] = { quantity: item.quantity };
      });
      setSelectedItems(initial);
    } catch (error) {
      console.error("Error loading order:", error);
      toast.error(L("فشل تحميل الطلب", "Failed to load order"));
      router.push("/orders");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOrder();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.orderId, router]);

  const handleItemToggle = (itemId: string, checked: boolean) => {
    if (checked) {
      const item = items.find((i) => i.id === itemId);
      setSelectedItems((prev) => ({
        ...prev,
        [itemId]: { quantity: item?.quantity || 1 },
      }));
    } else {
      setSelectedItems((prev) => {
        const next = { ...prev };
        delete next[itemId];
        return next;
      });
    }
  };

  const handleQuantityChange = (itemId: string, quantity: number) => {
    const item = items.find((i) => i.id === itemId);
    const maxQuantity = item?.quantity || 1;
    const validQuantity = Math.max(1, Math.min(quantity, maxQuantity));
    setSelectedItems((prev) => ({
      ...prev,
      [itemId]: { ...prev[itemId], quantity: validQuantity },
    }));
  };

  const setReplacement = (orderItemId: string, patch: Partial<LineState>) => {
    setSelectedItems((prev) => ({
      ...prev,
      [orderItemId]: { ...prev[orderItemId], ...patch },
    }));
  };

  const selectedEntries = useMemo(() => Object.entries(selectedItems), [selectedItems]);
  const selectedCount = selectedEntries.length;

  /** An exchange line is only complete once a replacement has actually been picked. */
  const resolveExchangeItemId = (orderItemId: string, line: LineState): string | undefined => {
    if (line.replacementMode === "other") return line.exchangeItemId;
    if (line.replacementMode === "same") {
      const orderItem = items.find((i: any) => i.id === orderItemId);
      return orderItem?.item?.id || orderItem?.itemId;
    }
    return undefined;
  };

  const missingReplacement =
    returnKind === "EXCHANGE" &&
    selectedEntries.some(([orderItemId, line]) => !resolveExchangeItemId(orderItemId, line));

  const canSubmit =
    !!returnKind && !!reason.trim() && selectedCount > 0 && !missingReplacement && !submitting;

  const handleSubmit = async () => {
    if (!returnKind) {
      toast.error(L("اختار نوع الطلب الأول: استرداد فلوسك ولا استبدال.", "Pick a request type first: refund or exchange."));
      return;
    }
    if (!reason.trim()) {
      toast.error(
        returnKind === "REFUND_ONLY"
          ? L("اكتب سبب الاسترداد من فضلك.", "Please tell us why you want a refund.")
          : L("اكتب سبب الاستبدال من فضلك.", "Please tell us why you want an exchange.")
      );
      return;
    }
    if (selectedCount === 0) {
      toast.error(L("اختار صنف واحد على الأقل.", "Please select at least one item."));
      return;
    }
    if (missingReplacement) {
      toast.error(L("لازم تختار الصنف البديل لكل صنف في الاستبدال.", "Pick a replacement for every item you're exchanging."));
      return;
    }

    const selectedItemsList = selectedEntries
      .filter(([, data]) => data.quantity > 0)
      .map(([orderItemId, data]) => {
        if (returnKind === "REFUND_ONLY") {
          // Money back: no exchange line at all, so the backend types the
          // request REFUND_ONLY and reverses the commission on completion.
          return { orderItemId, quantity: data.quantity };
        }
        return {
          orderItemId,
          quantity: data.quantity,
          exchangeItemId: resolveExchangeItemId(orderItemId, data),
          exchangeQuantity: data.quantity,
        };
      });

    setSubmitting(true);
    try {
      await apiClient.createReturnRequest({
        orderId: params.orderId,
        reason,
        isShippingError: false,
        items: selectedItemsList,
      });
      toast.success(
        returnKind === "REFUND_ONLY"
          ? L("تم إرسال طلب استرداد فلوسك.", "Refund request submitted.")
          : L("تم إرسال طلب الاستبدال.", "Exchange request submitted.")
      );
      router.push("/returns");
    } catch (error: any) {
      console.error("Error creating return:", error);
      toast.error(friendlyError(error, locale));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <PageContainer>
        <div className="mx-auto max-w-3xl space-y-6" aria-busy="true">
          <div className="space-y-3 border-b border-border pb-6">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-9 w-64 max-w-full" />
            <Skeleton className="h-4 w-80 max-w-full" />
          </div>
          <Skeleton className="h-10 rounded-md" />
          <Skeleton className="h-48 rounded-md" />
          <Skeleton className="h-72 rounded-md" />
          <Skeleton className="h-40 rounded-md" />
        </div>
      </PageContainer>
    );
  }

  // A failed load still redirects to /orders (loadOrder, unchanged); this is
  // what shows while that navigation happens, with a retry in case it doesn't.
  if (!order) {
    return (
      <PageContainer>
        <div className="mx-auto max-w-3xl">
          <ErrorState
            title={L("تعذّر تحميل الطلب", "We couldn't load this order")}
            description={L(
              "حصلت مشكلة وإحنا بنجيب بيانات الطلب. حاول تاني.",
              "Something went wrong while loading the order. Please try again."
            )}
            onRetry={loadOrder}
          />
        </div>
      </PageContainer>
    );
  }

  const backLink = (
    <Link
      href={`/orders/${order.id}`}
      className="-ms-1 inline-flex min-h-11 items-center gap-1.5 rounded px-1 text-small text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <ArrowRight className="size-4 ltr:rotate-180" />
      {L("العودة للطلب", "Back to order")}
    </Link>
  );

  // Check if order is delivered
  if (order.status !== "DELIVERED") {
    return (
      <PageContainer>
        <div className="mx-auto max-w-3xl space-y-4">
          {backLink}
          <Card className="border-destructive/40 bg-destructive-soft">
            <CardContent className="flex items-start gap-3 p-5 sm:p-6">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-destructive/10 text-destructive">
                <AlertCircle className="size-5" />
              </div>
              <div>
                <h3 className="text-body font-semibold text-foreground">
                  {L("لا يمكن طلب إرجاع", "Returns not available")}
                </h3>
                <p className="mt-1 text-small text-muted-foreground">
                  {locale === "ar"
                    ? `الإرجاع والاستبدال متاحين فقط بعد تسليم الطلب. حالة الطلب الحالية: ${order.status}`
                    : `Returns and exchanges are only available after delivery. Current status: ${order.status}`}
                </p>
                <Button variant="outline" size="lg" className="mt-4" asChild>
                  <Link href={`/orders/${order.id}`}>{L("العودة للطلب", "Back to order")}</Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </PageContainer>
    );
  }

  const isExchange = returnKind === "EXCHANGE";

  const expectedRefund = selectedEntries.reduce((sum, [orderItemId, line]) => {
    const oi = items.find((i: any) => i.id === orderItemId);
    return sum + Number(oi?.price || 0) * (line.quantity || 0);
  }, 0);

  // Display-only progress for the one-page form (no change to what is submitted).
  const flowSteps = [
    { key: "kind", label: L("نوع الطلب", "Request type"), done: !!returnKind },
    {
      key: "items",
      label: L("الأصناف", "Items"),
      done: !!returnKind && selectedCount > 0 && !missingReplacement,
    },
    { key: "reason", label: L("السبب", "Reason"), done: !!reason.trim() },
    { key: "review", label: L("المراجعة", "Review"), done: false },
  ];

  const submitContent = submitting ? (
    <>
      <Loader2 className="size-4 animate-spin" />
      {L("جاري الإرسال...", "Submitting...")}
    </>
  ) : (
    <>
      {returnKind === "EXCHANGE" ? <Repeat className="size-4" /> : <RotateCcw className="size-4" />}
      {returnKind === "EXCHANGE"
        ? L("إرسال طلب الاستبدال", "Submit exchange request")
        : L("إرسال طلب الاسترداد", "Submit refund request")}
    </>
  );

  return (
    <PageContainer>
      {/* Flow template: one focused column, progress on top, and the submit
          action in a sticky bar on phones (inline from md up). */}
      <div className="mx-auto max-w-3xl space-y-6">
        <PageHeader
          className="mb-0 md:mb-0"
          breadcrumb={backLink}
          title={L("طلب إرجاع جديد", "New return request")}
          description={L(
            "اختار تسترد فلوسك ولا تستبدل الصنف، وحدد الأصناف والسبب.",
            "Choose your money back or a replacement, then pick the items and tell us why."
          )}
        />

        <ReturnFlowSteps steps={flowSteps} locale={locale} />

        {/* Step 1 — What do you want? */}
        <ReturnStepCard
          n={1}
          title={L("عايز إيه بالظبط؟", "What would you like?")}
          description={L(
            "اختار واحد من الاتنين — تقدر تغيّر اختيارك قبل الإرسال.",
            "Pick one — you can change it before you submit."
          )}
        >
          <div
            role="radiogroup"
            aria-label={L("نوع الطلب", "Request type")}
            className="grid gap-3 sm:grid-cols-2"
          >
            <KindOption
              selected={returnKind === "REFUND_ONLY"}
              onSelect={() => setReturnKind("REFUND_ONLY")}
              icon={<Wallet />}
              title={L("استرداد فلوسي", "Get my money back")}
              body={L(
                "ترجّع الصنف وتاخد قيمته. أول ما مونترا تستلم المرتجع وتعتمده، بيتقيد المبلغ رصيد في محفظتك على المنصة على طول وتقدر تستخدمه في أي طلب. لو حبيت تحويل بنكي أو إنستاباي بدل الرصيد، فريقنا يقدر يعمله ويظهر رقم التحويل في صفحة المرتجع.",
                "You send the item back and get its value. Once Montra receives and approves it, the amount is credited to your Montra wallet straight away and you can spend it on any order. If you'd rather have a bank or InstaPay transfer, our team can do that instead and the transfer reference shows on the return page."
              )}
              testId="return-kind-refund"
            />
            <KindOption
              selected={returnKind === "EXCHANGE"}
              onSelect={() => setReturnKind("EXCHANGE")}
              icon={<Repeat />}
              title={L("استبدال بصنف تاني", "Exchange for another item")}
              body={L(
                "ترجّع الصنف ومونترا تبعتلك البديل اللي تختاره. مفيش فلوس بترجع في الحالة دي — الطلب بيفضل زي ما هو والبديل بيتشحن لك.",
                "You send the item back and Montra ships the replacement you choose. No money is returned here — the order stands and the replacement is delivered."
              )}
              testId="return-kind-exchange"
            />
          </div>
        </ReturnStepCard>

        {/* Step 2 — Items */}
        <ReturnStepCard
          n={2}
          title={
            <span className="flex items-center gap-2">
              <Package className="size-5 text-muted-foreground" />
              {isExchange
                ? L("اختار الأصناف اللي عايز تستبدلها", "Select the items to exchange")
                : L("اختار الأصناف اللي عايز ترجّعها", "Select the items to return")}
            </span>
          }
          description={
            isExchange
              ? L(
                  "لكل صنف، حدد هتاخد نفس الصنف جديد ولا صنف تاني من الكتالوج.",
                  "For each item, say whether you want the same product again or a different one from the catalogue."
                )
              : L(
                  "المبلغ اللي هيترد هو قيمة الأصناف اللي هتختارها في الطلب.",
                  "The refund equals the value of the items you pick, as charged on the order."
                )
          }
        >
          <div className="space-y-3">
            {items.map((item) => (
              <ReturnItemCard
                key={item.id}
                item={item}
                line={selectedItems[item.id]}
                returnKind={returnKind}
                locale={locale}
                onToggle={(checked) => handleItemToggle(item.id, checked)}
                onQuantityChange={(quantity) => handleQuantityChange(item.id, quantity)}
                onReplacementChange={(patch) => setReplacement(item.id, patch)}
              />
            ))}
          </div>
        </ReturnStepCard>

        {/* Step 3 — Reason */}
        <ReturnStepCard
          n={3}
          title={isExchange ? L("سبب الاستبدال", "Reason for the exchange") : L("سبب الإرجاع", "Reason for the return")}
        >
          <div className="space-y-2">
            <Label htmlFor="reason">
              {L("السبب", "Reason")} <span className="text-destructive">*</span>
            </Label>
            <Textarea
              id="reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={L(
                "اكتب السبب (مثلاً: الصنف وصل تالف، أو مش مطابق للمواصفات)...",
                "Describe the reason (e.g. arrived damaged, or doesn't match the spec)..."
              )}
              rows={4}
            />
          </div>
        </ReturnStepCard>

        {/* Step 4 — Review & submit */}
        <ReturnStepCard n={4} title={L("راجع وابعت", "Review and send")}>
          <div className="space-y-4">
            <ReturnSummaryCard
              order={order}
              returnKind={returnKind}
              selectedCount={selectedCount}
              expectedRefund={expectedRefund}
            />

            <div className="flex items-start gap-2.5 rounded-md border border-info/20 bg-info-soft px-4 py-3 text-small leading-relaxed text-info">
              <Info className="mt-0.5 size-4 shrink-0" />
              <span>
                {returnKind === "REFUND_ONLY"
                  ? L(
                      "فريق مونترا بيراجع الطلب ويستلم المرتجع، وبعدها بنعتمد رد المبلغ. هتلاقي المبلغ وطريقة الرد في صفحة المرتجع.",
                      "Montra reviews the request and receives the item, then approves the refund. The amount and method appear on the return page."
                    )
                  : L(
                      "فريق مونترا بيراجع طلبك ويبعتلك البديل، وهنبلغك بكل خطوة.",
                      "Montra reviews your request and ships the replacement; you'll be notified at every step."
                    )}
              </span>
            </div>

            {missingReplacement && (
              <div
                role="status"
                className="flex items-start gap-2.5 rounded-md border border-warning/25 bg-warning-soft px-4 py-3 text-small leading-relaxed text-warning"
              >
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                <span>
                  {L(
                    "لسه محتاج تختار الصنف البديل لكل صنف اخترته.",
                    "You still need to pick a replacement for every selected item."
                  )}
                </span>
              </div>
            )}

            <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
              <Button variant="outline" size="lg" asChild className="sm:w-auto">
                <Link href={`/orders/${order.id}`}>{t.common.cancel}</Link>
              </Button>
              {/* Inline submit from md up; phones use the sticky bar below. */}
              <Button
                onClick={handleSubmit}
                disabled={!canSubmit}
                size="lg"
                variant="electric"
                className="hidden md:inline-flex"
                data-testid="submit-return"
              >
                {submitContent}
              </Button>
            </div>

            <p className="flex items-center justify-center gap-1.5 text-caption text-muted-foreground">
              <ShieldCheck className="size-3.5" />
              {L("طلب آمن وموثّق", "Secure, tracked request")}
            </p>
          </div>
        </ReturnStepCard>
      </div>

      <StickyActionBar>
        <Button
          onClick={handleSubmit}
          disabled={!canSubmit}
          size="touch"
          variant="electric"
          data-testid="submit-return-mobile"
        >
          {submitContent}
        </Button>
      </StickyActionBar>
    </PageContainer>
  );
}
