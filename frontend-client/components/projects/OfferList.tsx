"use client";

import React from "react";
import { motion } from "framer-motion";
import type { SupplierOffer, UnfulfillableBomItem } from "@/lib/types";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { SectionHeader } from "@/components/ui/section-header";
import { StepHint } from "@/components/ui/step-hint";
import {
  ChevronDown,
  ChevronUp,
  Printer,
  Package,
  Calendar,
  DollarSign,
  CheckCircle,
  Sparkles,
  AlertTriangle,
  Inbox,
  Trophy,
  Truck,
  Building2,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { apiClient } from "@/lib/api/client";
import { useRouter } from "next/navigation";
import { useLanguage } from "@/components/providers/LanguageProvider";

interface OfferListProps {
  offers: SupplierOffer[];
  projectId: string;
  projectStatus?: string;
  onGenerateOffers?: () => Promise<void> | void;
  generating?: boolean;
  canGenerate?: boolean;
  /** BOM items no supplier carries — shown in the empty state */
  unfulfillableItems?: UnfulfillableBomItem[];
}

const isComposite = (offer: SupplierOffer) => offer.type === "COMPOSITE";

/**
 * Pre-award, the backend anonymizes offers: no supplier identity, no per-line
 * prices. We detect that to drive the masked presentation (alias + "revealed
 * after acceptance" hints) without breaking the post-award detailed view.
 */
const isAnonymized = (offer: SupplierOffer) =>
  !!offer.supplierAlias && !offer.supplier && offer.supplierId == null;

/** Anonymized offers carry trust signals on their lines; surface "verified". */
const offerIsVerified = (offer: SupplierOffer) =>
  !!offer.items?.length &&
  offer.items.every((item) => item.supplier?.isVerified);

export function OfferList({
  offers,
  projectId,
  projectStatus,
  onGenerateOffers,
  generating,
  canGenerate = true,
  unfulfillableItems = [],
}: OfferListProps) {
  const [hasGenerated, setHasGenerated] = React.useState(false);
  const [expandedOfferId, setExpandedOfferId] = React.useState<string | null>(null);
  const [acceptingOfferId, setAcceptingOfferId] = React.useState<string | null>(null);
  const [confirmDialogOpen, setConfirmDialogOpen] = React.useState(false);
  const [selectedOffer, setSelectedOffer] = React.useState<SupplierOffer | null>(null);
  const { toast } = useToast();
  const router = useRouter();
  const { t, locale } = useLanguage();

  const handleGenerate = async () => {
    setHasGenerated(true);
    if (onGenerateOffers) {
      await onGenerateOffers();
    }
  };

  const toggleExpand = (offerId: string) => {
    setExpandedOfferId(expandedOfferId === offerId ? null : offerId);
  };

  const handleAcceptClick = (offer: SupplierOffer) => {
    setSelectedOffer(offer);
    setConfirmDialogOpen(true);
  };

  const handleConfirmAccept = async () => {
    if (!selectedOffer) return;

    setAcceptingOfferId(selectedOffer.id);
    try {
      const result = await apiClient.acceptOffer(projectId, selectedOffer.id);

      toast({
        title: t.projectDetails.offerList.offerAccepted,
        description:
          result.orders && result.orders.length > 1
            ? t.projectDetails.offerList.ordersCreated.replace(
                "{count}",
                result.orders.length.toString()
              )
            : t.projectDetails.offerList.orderCreated.replace(
                "{orderNumber}",
                result.order.orderNumber
              ),
      });

      setConfirmDialogOpen(false);

      // Redirect to the project-order details page. Accepting an offer creates a
      // ProjectOrder (separate table from regular Orders), so it must NOT be
      // opened via /orders/:id — that route looks up the `order` table and 404s.
      // The /project-orders/:id route is keyed by PROJECT id and resolves the
      // associated project order via GET /projects/:id/order.
      setTimeout(() => {
        router.push(`/project-orders/${projectId}`);
      }, 1000);
    } catch (error: any) {
      toast({
        title: t.common.error,
        description: error.response?.data?.message || t.projectDetails.offerList.acceptError,
        variant: "destructive",
      });
    } finally {
      setAcceptingOfferId(null);
    }
  };

  const isProjectOrdered = projectStatus === 'ORDERED';

  // Presentation-only helper: cheapest total across offers, for compare deltas.
  const bestPrice =
    offers.length > 0
      ? Math.min(...offers.map((o) => o.totalPrice))
      : 0;

  const handlePrint = (offer: SupplierOffer) => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    const anonymized = isAnonymized(offer);
    const offerTitle = anonymized
      ? t.projectDetails.offerList.offerAlias.replace(
          "{alias}",
          offer.supplierAlias || String(offer.rank)
        )
      : offer.supplier?.companyName ||
        (isComposite(offer)
          ? `Composite Offer — ${offer.supplierCount ?? 0} suppliers`
          : "Supplier");
    const moneyOrPlaceholder = (value?: number) =>
      typeof value === "number"
        ? `${value.toLocaleString("en-EG", { maximumFractionDigits: 0 })} ${offer.currency}`
        : t.projectDetails.offerList.revealedAfterAccept;

    const printContent = `
      <!DOCTYPE html>
      <html>
        <head>
          <title>Supplier Offer - ${offerTitle}</title>
          <style>
            body {
              font-family: Arial, sans-serif;
              padding: 40px;
              color: #333;
            }
            .header {
              border-bottom: 3px solid #2563eb;
              padding-bottom: 20px;
              margin-bottom: 30px;
            }
            .header h1 {
              margin: 0;
              color: #1e40af;
              font-size: 28px;
            }
            .header .rank {
              color: #6b7280;
              font-size: 14px;
              margin-top: 5px;
            }
            .info-grid {
              display: grid;
              grid-template-columns: 1fr 1fr;
              gap: 20px;
              margin-bottom: 30px;
            }
            .info-box {
              background: #f9fafb;
              padding: 15px;
              border-radius: 8px;
              border-left: 4px solid #2563eb;
            }
            .info-box label {
              display: block;
              font-size: 12px;
              color: #6b7280;
              text-transform: uppercase;
              margin-bottom: 5px;
            }
            .info-box value {
              display: block;
              font-size: 18px;
              font-weight: bold;
              color: #1f2937;
            }
            .items-table {
              width: 100%;
              border-collapse: collapse;
              margin-top: 20px;
            }
            .items-table th {
              background: #1e40af;
              color: white;
              padding: 12px;
              text-align: left;
              font-size: 12px;
              text-transform: uppercase;
            }
            .items-table td {
              padding: 12px;
              border-bottom: 1px solid #e5e7eb;
            }
            .items-table tr:last-child td {
              border-bottom: none;
            }
            .total-row {
              background: #f9fafb;
              font-weight: bold;
              font-size: 16px;
            }
            .footer {
              margin-top: 40px;
              padding-top: 20px;
              border-top: 2px solid #e5e7eb;
              text-align: center;
              color: #6b7280;
              font-size: 12px;
            }
            @media print {
              body { padding: 20px; }
              .no-print { display: none; }
            }
          </style>
        </head>
        <body>
          <div class="header">
            <h1>${offerTitle}</h1>
            <div class="rank">Offer Rank #${offer.rank}</div>
          </div>

          <div class="info-grid">
            <div class="info-box">
              <label>Total Price</label>
              <value>${offer.totalPrice.toLocaleString("en-EG", { maximumFractionDigits: 0 })} ${offer.currency}</value>
            </div>
            <div class="info-box">
              <label>Delivery Estimate</label>
              <value>${offer.deliveryEstimateDays} days</value>
            </div>
            <div class="info-box">
              <label>Coverage</label>
              <value>${(offer.coverageRatio * 100).toFixed(0)}%</value>
            </div>
            <div class="info-box">
              <label>Availability Score</label>
              <value>${offer.availabilityScore.toFixed(0)}</value>
            </div>
          </div>

          <h2 style="margin-top: 30px; margin-bottom: 15px; color: #1e40af;">Items Breakdown</h2>
          <table class="items-table">
            <thead>
              <tr>
                <th>Item</th>
                <th>Quantity</th>
                <th>Unit Price</th>
                <th>Total</th>
              </tr>
            </thead>
            <tbody>
              ${offer.items?.map(item => `
                <tr>
                  <td>${item.item?.name || item.bomItem?.productRole || 'Item'}${
                    isComposite(offer)
                      ? anonymized
                        ? ` — ${t.projectDetails.offerList.supplierNumber.replace(
                            "{number}",
                            String(item.supplierNumber ?? "?")
                          )}`
                        : item.supplier?.companyName
                        ? ` — ${item.supplier.companyName}`
                        : ''
                      : ''
                  }</td>
                  <td>${item.quantity} ${item.bomItem?.unit || 'PCS'}</td>
                  <td>${moneyOrPlaceholder(item.unitPrice)}</td>
                  <td>${moneyOrPlaceholder(item.totalPrice)}</td>
                </tr>
              `).join('') || ''}
              <tr class="total-row">
                <td colspan="3" style="text-align: right;">Total:</td>
                <td>${offer.totalPrice.toLocaleString("en-EG", { maximumFractionDigits: 0 })} ${offer.currency}</td>
              </tr>
            </tbody>
          </table>

          <div class="footer">
            <p>Generated on ${new Date().toLocaleDateString()} at ${new Date().toLocaleTimeString()}</p>
            <p>This is an automated offer. Please contact the supplier for confirmation.</p>
          </div>
        </body>
      </html>
    `;

    printWindow.document.write(printContent);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => {
      printWindow.print();
      printWindow.close();
    }, 250);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <SectionHeader
          title={t.projectDetails.offerList.title}
          description={t.projectDetails.offerList.subtitle}
        />
        {onGenerateOffers && (
          <Button
            variant="electric"
            onClick={handleGenerate}
            disabled={generating || !canGenerate}
            className="shrink-0"
            title={
              !canGenerate ? t.projectDetails.offerList.confirmBomFirst : undefined
            }
          >
            <Sparkles className="size-4" />
            {generating
              ? t.projectDetails.offerList.generating
              : t.projectDetails.offerList.generate}
          </Button>
        )}
      </div>

      <StepHint>{t.guidance.bom.offersTip}</StepHint>

      {offers.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            {!hasGenerated ? (
              <div className="flex flex-col items-center gap-3">
                <div className="rounded-full bg-accent p-4">
                  <Inbox className="size-6 text-primary" />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-medium">
                    {t.projectDetails.offerList.noOffersYet}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {t.projectDetails.offerList.noOffersSubtitle}
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-warning-soft">
                  <AlertTriangle className="size-7 text-warning" />
                </div>
                <div className="space-y-1">
                  <p className="font-semibold">
                    {t.projectDetails.offerList.noOffersAvailable}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {t.projectDetails.offerList.noOffersMessage}
                  </p>
                </div>
                {unfulfillableItems.length > 0 ? (
                  <div className="space-y-2 pt-1 text-xs">
                    <p className="font-medium text-foreground">
                      {t.projectDetails.offerList.unfulfillableTitle}
                    </p>
                    <ul className="mx-auto max-w-md list-inside list-disc space-y-1 text-start text-muted-foreground">
                      {unfulfillableItems.map((item) => (
                        <li key={item.bomItemId}>
                          {item.itemName ||
                            t.projectDetails.offerList.supplier}{" "}
                          × {item.quantity}
                        </li>
                      ))}
                    </ul>
                    <p className="pt-2 text-muted-foreground">
                      {t.projectDetails.offerList.tryAdjusting}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2 pt-1 text-xs text-muted-foreground">
                    <p>{t.projectDetails.offerList.possibleReasons}</p>
                    <ul className="mx-auto max-w-md list-inside list-disc space-y-1 text-start">
                      <li>{t.projectDetails.offerList.reason1}</li>
                      <li>{t.projectDetails.offerList.reason2}</li>
                      <li>{t.projectDetails.offerList.reason3}</li>
                    </ul>
                    <p className="pt-2">{t.projectDetails.offerList.tryAdjusting}</p>
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {offers.some((o) => isAnonymized(o)) && (
            <div className="flex items-start gap-3 rounded-lg border border-electric/20 bg-electric/5 p-4 text-sm text-muted-foreground">
              <Building2 className="mt-0.5 size-4 shrink-0 text-electric" />
              <span className="leading-relaxed">
                {t.projectDetails.offerList.anonymizedHint}
              </span>
            </div>
          )}
          {offers.map((offer, idx) => {
            const isExpanded = expandedOfferId === offer.id;
            const isBest = offer.rank === 1;
            const priceDelta = offer.totalPrice - bestPrice;
            return (
              <motion.div
                key={offer.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.4,
                  ease: "easeOut",
                  delay: Math.min(idx * 0.04, 0.24),
                }}
              >
                <Card
                  className={
                    isBest
                      ? "hover-lift relative overflow-hidden border-electric/40 ring-1 ring-electric/20"
                      : "hover-lift relative overflow-hidden"
                  }
                >
                  {isBest && (
                    <span
                      aria-hidden
                      className="absolute inset-y-0 start-0 w-1 bg-electric"
                    />
                  )}
                  <CardContent className="p-0">
                    {/* Header - Always Visible */}
                    <div className="flex flex-col gap-4 p-5 md:flex-row md:items-center md:justify-between">
                      <div className="flex-1 space-y-1.5">
                        <div className="flex items-center gap-2">
                          {isBest ? (
                            <Badge variant="electric">
                              <Trophy className="size-3" />
                              {t.projectDetails.offerList.rank} #{offer.rank}
                            </Badge>
                          ) : (
                            <Badge variant="secondary">
                              {t.projectDetails.offerList.rank} #{offer.rank}
                            </Badge>
                          )}
                          {isComposite(offer) && (
                            <Badge variant="info">
                              <Building2 className="size-3" />
                              {t.projectDetails.offerList.compositeOffer}
                            </Badge>
                          )}
                        </div>
                        <p className="text-base font-semibold tracking-tight">
                          {isAnonymized(offer)
                            ? t.projectDetails.offerList.offerAlias.replace(
                                "{alias}",
                                offer.supplierAlias || String(offer.rank)
                              )
                            : isComposite(offer)
                            ? t.projectDetails.offerList.compositeSuppliers.replace(
                                "{count}",
                                String(offer.supplierCount ?? 0)
                              )
                            : offer.supplier?.companyName ||
                              t.projectDetails.offerList.supplier}
                        </p>
                        {isComposite(offer) && (
                          <p className="max-w-xl text-xs leading-relaxed text-muted-foreground">
                            {t.projectDetails.offerList.compositeHint}
                          </p>
                        )}
                        {isAnonymized(offer) && offerIsVerified(offer) && (
                          <Badge variant="success" className="w-fit">
                            <CheckCircle className="size-3" />
                            {t.projectDetails.offerList.verifiedSupplier}
                          </Badge>
                        )}
                        <p className="text-xs text-muted-foreground">
                          {t.projectDetails.offerList.coverage}:{" "}
                          <span className="font-semibold text-success">
                            {(offer.coverageRatio * 100).toFixed(0)}%
                          </span>{" "}
                          • {t.projectDetails.offerList.availability}:{" "}
                          <span className="font-semibold text-foreground">
                            {offer.availabilityScore.toFixed(0)}
                          </span>
                        </p>
                      </div>
                      <div className="space-y-1 md:text-end">
                        <p className="text-xs uppercase tracking-wide text-muted-foreground">
                          {t.projectDetails.offerList.totalPrice}
                        </p>
                        <p className="text-xl font-bold tracking-tight tabular-nums text-primary">
                          {offer.totalPrice.toLocaleString("en-EG", { maximumFractionDigits: 0 })} {offer.currency}
                        </p>
                        {priceDelta > 0 ? (
                          <p className="text-xs font-semibold text-warning tabular-nums">
                            +{priceDelta.toLocaleString("en-EG", { maximumFractionDigits: 0 })} {offer.currency}{" "}
                            <span className="font-normal text-muted-foreground">
                              {locale === "ar"
                                ? "مقابل الأفضل"
                                : "vs best"}
                            </span>
                          </p>
                        ) : (
                          <p className="text-xs font-semibold text-success">
                            {locale === "ar"
                              ? "أفضل سعر"
                              : "Lowest price"}
                          </p>
                        )}
                        <p className="flex items-center gap-1 text-xs text-muted-foreground md:justify-end">
                          <Truck className="size-3.5" />
                          {offer.deliveryEstimateDays}{" "}
                          {t.projectDetails.offerList.days}
                        </p>
                      </div>
                    <div className="flex gap-2 md:flex-col">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => toggleExpand(offer.id)}
                        className="flex-1 md:flex-none"
                      >
                        {isExpanded ? (
                          <>
                            <ChevronUp className="size-4" />
                            {t.projectDetails.offerList.hide}
                          </>
                        ) : (
                          <>
                            <ChevronDown className="size-4" />
                            {t.projectDetails.offerList.details}
                          </>
                        )}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handlePrint(offer)}
                        className="flex-1 md:flex-none"
                      >
                        <Printer className="size-4" />
                        {t.projectDetails.offerList.print}
                      </Button>
                      {!isProjectOrdered && (
                        <Button
                          size="sm"
                          variant="success"
                          onClick={() => handleAcceptClick(offer)}
                          disabled={acceptingOfferId === offer.id}
                          className="flex-1 md:flex-none"
                        >
                          <CheckCircle className="size-4" />
                          {acceptingOfferId === offer.id
                            ? t.projectDetails.offerList.accepting
                            : t.projectDetails.offerList.accept}
                        </Button>
                      )}
                    </div>
                  </div>

                  {/* Expanded Details */}
                  {isExpanded && (
                    <div className="space-y-5 border-t border-border bg-surface/60 p-5">
                      {/* Summary Stats */}
                      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                        <div className="rounded-lg border border-electric/20 bg-electric/5 p-3">
                          <div className="mb-1 flex items-center gap-2 text-xs text-muted-foreground">
                            <DollarSign className="size-3.5" />
                            <span>{t.projectDetails.offerList.totalPrice}</span>
                          </div>
                          <p className="text-lg font-bold tabular-nums text-primary">
                            {offer.totalPrice.toLocaleString("en-EG", { maximumFractionDigits: 0 })}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {offer.currency}
                          </p>
                        </div>
                        <div className="rounded-lg border border-border bg-card p-3">
                          <div className="mb-1 flex items-center gap-2 text-xs text-muted-foreground">
                            <Calendar className="size-3.5" />
                            <span>{t.projectDetails.offerList.delivery}</span>
                          </div>
                          <p className="text-lg font-semibold">
                            {offer.deliveryEstimateDays}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {t.projectDetails.offerList.days}
                          </p>
                        </div>
                        <div className="rounded-lg border border-border bg-card p-3">
                          <div className="mb-1 flex items-center gap-2 text-xs text-muted-foreground">
                            <Package className="size-3.5" />
                            <span>{t.projectDetails.offerList.items}</span>
                          </div>
                          <p className="text-lg font-semibold">
                            {offer.items?.length || 0}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {t.projectDetails.offerList.products}
                          </p>
                        </div>
                        <div className="rounded-lg border border-border bg-card p-3">
                          <div className="mb-1 flex items-center gap-2 text-xs text-muted-foreground">
                            <CheckCircle className="size-3.5" />
                            <span>{t.projectDetails.offerList.coverage}</span>
                          </div>
                          <p className="text-lg font-semibold text-success">
                            {(offer.coverageRatio * 100).toFixed(0)}%
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {t.projectDetails.offerList.complete}
                          </p>
                        </div>
                      </div>

                      {/* Items Table */}
                      <div>
                        <h4 className="mb-3 text-sm font-semibold">
                          {t.projectDetails.offerList.itemsBreakdown}
                        </h4>
                        <div className="overflow-x-auto rounded-lg border border-border">
                          <table className="w-full text-sm">
                            <thead className="bg-surface text-xs uppercase tracking-wide text-muted-foreground">
                              <tr>
                                <th className="px-3 py-2 text-start font-medium">
                                  {t.projectDetails.bomTable.item}
                                </th>
                                <th className="px-3 py-2 text-start font-medium">
                                  {t.projectDetails.bomTable.category}
                                </th>
                                {isComposite(offer) && (
                                  <th className="px-3 py-2 text-start font-medium">
                                    {t.projectDetails.offerList.supplier}
                                  </th>
                                )}
                                <th className="px-3 py-2 text-end font-medium">
                                  {t.projectDetails.offerList.qty}
                                </th>
                                <th className="px-3 py-2 text-end font-medium">
                                  {t.projectDetails.offerList.unitPrice}
                                </th>
                                <th className="px-3 py-2 text-end font-medium">
                                  {t.projectDetails.offerList.total}
                                </th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-border">
                              {offer.items?.map((item) => (
                                <tr key={item.id}>
                                  <td className="px-3 py-3">
                                    <div className="font-medium">
                                      {item.item?.name ||
                                        item.bomItem?.productRole ||
                                        t.projectDetails.bomTable.item}
                                    </div>
                                    {item.item?.description && (
                                      <div className="mt-1 text-xs text-muted-foreground">
                                        {item.item.description}
                                      </div>
                                    )}
                                  </td>
                                  <td className="px-3 py-3 text-muted-foreground">
                                    {item.item?.category?.name ||
                                      item.bomItem?.category ||
                                      "-"}
                                  </td>
                                  {isComposite(offer) && (
                                    <td className="px-3 py-3">
                                      <span className="font-medium">
                                        {isAnonymized(offer)
                                          ? t.projectDetails.offerList.supplierNumber.replace(
                                              "{number}",
                                              String(item.supplierNumber ?? "?")
                                            )
                                          : item.supplier?.companyName || "-"}
                                      </span>
                                    </td>
                                  )}
                                  <td className="px-3 py-3 text-end">
                                    {item.quantity} {item.bomItem?.unit || "PCS"}
                                  </td>
                                  <td className="px-3 py-3 text-end">
                                    {typeof item.unitPrice === "number" ? (
                                      `${item.unitPrice.toLocaleString("en-EG", { maximumFractionDigits: 0 })} ${offer.currency}`
                                    ) : (
                                      <span className="text-xs italic text-muted-foreground">
                                        {t.projectDetails.offerList.revealedAfterAccept}
                                      </span>
                                    )}
                                  </td>
                                  <td className="px-3 py-3 text-end font-semibold">
                                    {typeof item.totalPrice === "number" ? (
                                      `${item.totalPrice.toLocaleString("en-EG", { maximumFractionDigits: 0 })} ${offer.currency}`
                                    ) : (
                                      <span className="text-xs font-normal italic text-muted-foreground">
                                        {t.projectDetails.offerList.revealedAfterAccept}
                                      </span>
                                    )}
                                  </td>
                                </tr>
                              ))}
                              <tr className="bg-surface font-semibold">
                                <td
                                  colSpan={isComposite(offer) ? 5 : 4}
                                  className="px-3 py-3 text-end"
                                >
                                  {t.projectDetails.offerList.total}:
                                </td>
                                <td className="px-3 py-3 text-end text-primary">
                                  {offer.totalPrice.toLocaleString("en-EG", { maximumFractionDigits: 0 })} {offer.currency}
                                </td>
                              </tr>
                            </tbody>
                          </table>
                        </div>
                      </div>

                      {/* Supplier Info */}
                      {offer.supplier && (
                        <div className="rounded-lg border border-border bg-card p-4">
                          <h4 className="mb-2 text-xs font-semibold text-muted-foreground">
                            {t.projectDetails.offerList.supplierInfo}
                          </h4>
                          <div className="grid grid-cols-2 gap-2 text-sm">
                            <div>
                              <span className="text-muted-foreground">
                                {t.projectDetails.offerList.company}:
                              </span>
                              <span className="ms-2">{offer.supplier.companyName}</span>
                            </div>
                            {offer.supplier.user?.name && (
                              <div>
                                <span className="text-muted-foreground">
                                  {t.projectDetails.offerList.contact}:
                                </span>
                                <span className="ms-2">
                                  {offer.supplier.user.name}
                                </span>
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* Confirmation Dialog */}
      <Dialog open={confirmDialogOpen} onOpenChange={setConfirmDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t.projectDetails.offerList.confirmOrder}</DialogTitle>
            <DialogDescription>
              {selectedOffer && isComposite(selectedOffer) ? (
                t.projectDetails.offerList.compositeConfirmMessage
              ) : selectedOffer && isAnonymized(selectedOffer) ? (
                t.projectDetails.offerList.confirmAnonymizedMessage
              ) : (
                <>
                  {t.projectDetails.offerList.confirmMessage}{" "}
                  <strong>{selectedOffer?.supplier?.companyName}</strong>?
                </>
              )}
            </DialogDescription>
          </DialogHeader>
          {selectedOffer && (
            <div className="space-y-3 py-4">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">{t.projectDetails.offerList.totalPrice}:</span>
                <span className="font-semibold">
                  {selectedOffer.totalPrice.toLocaleString("en-EG", { maximumFractionDigits: 0 })} {selectedOffer.currency}
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">{t.projectDetails.offerList.delivery}:</span>
                <span className="font-semibold">
                  {selectedOffer.deliveryEstimateDays} {t.projectDetails.offerList.days}
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">{t.projectDetails.offerList.items}:</span>
                <span className="font-semibold">
                  {selectedOffer.items?.length || 0} {t.projectDetails.offerList.products}
                </span>
              </div>
              <div className="mt-4 rounded-lg bg-accent p-4 text-sm text-accent-foreground">
                <p className="mb-1 font-medium">
                  {t.projectDetails.offerList.whatHappensNext}
                </p>
                <ul className="list-inside list-disc space-y-1 text-xs">
                  <li>{t.projectDetails.offerList.orderWillBeCreated}</li>
                  <li>{t.projectDetails.offerList.supplierWillBeNotified}</li>
                  <li>{t.projectDetails.offerList.redirectToOrder}</li>
                </ul>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setConfirmDialogOpen(false)}
              disabled={acceptingOfferId !== null}
            >
              {t.projectDetails.offerList.cancel}
            </Button>
            <Button
              variant="success"
              onClick={handleConfirmAccept}
              disabled={acceptingOfferId !== null}
            >
              {acceptingOfferId
                ? t.projectDetails.offerList.creatingOrder
                : t.projectDetails.offerList.confirmOrderButton}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}


