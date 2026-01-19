"use client";

import React from "react";
import type { SupplierOffer } from "@/lib/types";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ChevronDown, ChevronUp, Printer, Package, Calendar, DollarSign, CheckCircle } from "lucide-react";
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

interface OfferListProps {
  offers: SupplierOffer[];
  projectId: string;
  projectStatus?: string;
  onGenerateOffers?: () => Promise<void> | void;
  generating?: boolean;
  canGenerate?: boolean;
}

export function OfferList({ 
  offers, 
  projectId,
  projectStatus,
  onGenerateOffers, 
  generating, 
  canGenerate = true 
}: OfferListProps) {
  const [hasGenerated, setHasGenerated] = React.useState(false);
  const [expandedOfferId, setExpandedOfferId] = React.useState<string | null>(null);
  const [acceptingOfferId, setAcceptingOfferId] = React.useState<string | null>(null);
  const [confirmDialogOpen, setConfirmDialogOpen] = React.useState(false);
  const [selectedOffer, setSelectedOffer] = React.useState<SupplierOffer | null>(null);
  const { toast } = useToast();
  const router = useRouter();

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
        title: "Offer Accepted!",
        description: `Order ${result.order.orderNumber} has been created successfully.`,
      });

      setConfirmDialogOpen(false);
      
      // Redirect to order details
      setTimeout(() => {
        router.push(`/orders/${result.order.id}`);
      }, 1000);
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.response?.data?.message || "Failed to accept offer",
        variant: "destructive",
      });
    } finally {
      setAcceptingOfferId(null);
    }
  };

  const isProjectOrdered = projectStatus === 'ORDERED';

  const handlePrint = (offer: SupplierOffer) => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    const printContent = `
      <!DOCTYPE html>
      <html>
        <head>
          <title>Supplier Offer - ${offer.supplier?.companyName}</title>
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
            <h1>${offer.supplier?.companyName || 'Supplier'}</h1>
            <div class="rank">Offer Rank #${offer.rank}</div>
          </div>

          <div class="info-grid">
            <div class="info-box">
              <label>Total Price</label>
              <value>${offer.totalPrice.toFixed(2)} ${offer.currency}</value>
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
                  <td>${item.item?.name || item.bomItem?.productRole || 'Item'}</td>
                  <td>${item.quantity} ${item.bomItem?.unit || 'PCS'}</td>
                  <td>${item.unitPrice.toFixed(2)} ${offer.currency}</td>
                  <td>${item.totalPrice.toFixed(2)} ${offer.currency}</td>
                </tr>
              `).join('') || ''}
              <tr class="total-row">
                <td colspan="3" style="text-align: right;">Total:</td>
                <td>${offer.totalPrice.toFixed(2)} ${offer.currency}</td>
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
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-foreground">Supplier offers</h2>
          <p className="text-xs text-muted-foreground">
            Only suppliers with ALL items in stock will be shown.
          </p>
        </div>
        {onGenerateOffers && (
          <Button
            size="sm"
            className="rounded-full"
            onClick={handleGenerate}
            disabled={generating || !canGenerate}
            title={!canGenerate ? "Please confirm the BOM first" : undefined}
          >
            {generating ? "Generating..." : "Generate offers"}
          </Button>
        )}
      </div>

      {offers.length === 0 ? (
        <Card className="border border-gray-800 bg-gray-950">
          <CardContent className="py-8 text-center">
            {!hasGenerated ? (
              <div className="space-y-2">
                <p className="text-sm text-gray-400">
                  No offers yet. Click &quot;Generate offers&quot; to find suppliers.
                </p>
                <p className="text-xs text-gray-500">
                  Only suppliers with all BOM items in stock will be shown.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="mx-auto w-16 h-16 rounded-full bg-yellow-500/10 flex items-center justify-center">
                  <svg className="w-8 h-8 text-yellow-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                  </svg>
                </div>
                <div className="space-y-1">
                  <p className="text-base font-semibold text-gray-200">
                    No Supplier Offers Available
                  </p>
                  <p className="text-sm text-gray-400">
                    Sorry, no suppliers currently have all the items in your BOM with sufficient stock.
                  </p>
                </div>
                <div className="pt-2 space-y-2 text-xs text-gray-500">
                  <p>Possible reasons:</p>
                  <ul className="list-disc list-inside space-y-1 text-left max-w-md mx-auto">
                    <li>Items are out of stock with all suppliers</li>
                    <li>Requested quantities exceed available stock</li>
                    <li>Some items may not be available from any supplier</li>
                  </ul>
                  <p className="pt-2">Try adjusting your BOM or check back later.</p>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {offers.map((offer) => {
            const isExpanded = expandedOfferId === offer.id;
            return (
              <Card
                key={offer.id}
                className="border border-gray-800 bg-gradient-to-r from-gray-950 via-gray-900 to-slate-900"
              >
                <CardContent className="p-0">
                  {/* Header - Always Visible */}
                  <div className="flex flex-col gap-2 p-4 text-xs text-gray-200 md:flex-row md:items-center md:justify-between">
                    <div className="space-y-1 flex-1">
                      <p className="text-[11px] uppercase text-gray-500">
                        Rank #{offer.rank}
                      </p>
                      <p className="text-sm font-semibold">
                        {offer.supplier?.companyName || "Supplier"}
                      </p>
                      <p className="text-[11px] text-gray-400">
                        Coverage:{" "}
                        <span className="font-semibold text-emerald-300">
                          {(offer.coverageRatio * 100).toFixed(0)}%
                        </span>{" "}
                        • Availability:{" "}
                        <span className="font-semibold text-blue-300">
                          {offer.availabilityScore.toFixed(0)}
                        </span>
                      </p>
                    </div>
                    <div className="space-y-1 text-right md:text-left">
                      <p className="text-[11px] uppercase text-gray-500">
                        Total price
                      </p>
                      <p className="text-sm font-semibold text-primary">
                        {offer.totalPrice.toFixed(2)} {offer.currency}
                      </p>
                      <p className="text-[11px] text-gray-400">
                        Delivery:{" "}
                        <span className="font-semibold">
                          {offer.deliveryEstimateDays} days
                        </span>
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
                            <ChevronUp className="h-4 w-4 mr-1" />
                            Hide
                          </>
                        ) : (
                          <>
                            <ChevronDown className="h-4 w-4 mr-1" />
                            Details
                          </>
                        )}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handlePrint(offer)}
                        className="flex-1 md:flex-none"
                      >
                        <Printer className="h-4 w-4 mr-1" />
                        Print
                      </Button>
                      {!isProjectOrdered && (
                        <Button
                          size="sm"
                          onClick={() => handleAcceptClick(offer)}
                          disabled={acceptingOfferId === offer.id}
                          className="flex-1 md:flex-none bg-green-600 hover:bg-green-700"
                        >
                          <CheckCircle className="h-4 w-4 mr-1" />
                          {acceptingOfferId === offer.id ? "Accepting..." : "Accept"}
                        </Button>
                      )}
                    </div>
                  </div>

                  {/* Expanded Details */}
                  {isExpanded && (
                    <div className="border-t border-gray-800 bg-gray-950/50 p-4 space-y-4">
                      {/* Summary Stats */}
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                        <div className="bg-gray-900/50 rounded-lg p-3 border border-gray-800">
                          <div className="flex items-center gap-2 text-gray-400 text-xs mb-1">
                            <DollarSign className="h-3 w-3" />
                            <span>Total Price</span>
                          </div>
                          <p className="text-lg font-bold text-primary">
                            {offer.totalPrice.toFixed(2)}
                          </p>
                          <p className="text-xs text-gray-500">{offer.currency}</p>
                        </div>
                        <div className="bg-gray-900/50 rounded-lg p-3 border border-gray-800">
                          <div className="flex items-center gap-2 text-gray-400 text-xs mb-1">
                            <Calendar className="h-3 w-3" />
                            <span>Delivery</span>
                          </div>
                          <p className="text-lg font-bold text-blue-400">
                            {offer.deliveryEstimateDays}
                          </p>
                          <p className="text-xs text-gray-500">days</p>
                        </div>
                        <div className="bg-gray-900/50 rounded-lg p-3 border border-gray-800">
                          <div className="flex items-center gap-2 text-gray-400 text-xs mb-1">
                            <Package className="h-3 w-3" />
                            <span>Items</span>
                          </div>
                          <p className="text-lg font-bold text-emerald-400">
                            {offer.items?.length || 0}
                          </p>
                          <p className="text-xs text-gray-500">products</p>
                        </div>
                        <div className="bg-gray-900/50 rounded-lg p-3 border border-gray-800">
                          <div className="flex items-center gap-2 text-gray-400 text-xs mb-1">
                            <span className="h-3 w-3">✓</span>
                            <span>Coverage</span>
                          </div>
                          <p className="text-lg font-bold text-green-400">
                            {(offer.coverageRatio * 100).toFixed(0)}%
                          </p>
                          <p className="text-xs text-gray-500">complete</p>
                        </div>
                      </div>

                      {/* Items Table */}
                      <div>
                        <h4 className="text-sm font-semibold text-gray-300 mb-3">
                          Items Breakdown
                        </h4>
                        <div className="overflow-x-auto">
                          <table className="w-full text-xs">
                            <thead className="bg-gray-900 text-gray-400 uppercase text-[10px]">
                              <tr>
                                <th className="px-3 py-2 text-left">Item</th>
                                <th className="px-3 py-2 text-left">Category</th>
                                <th className="px-3 py-2 text-right">Qty</th>
                                <th className="px-3 py-2 text-right">Unit Price</th>
                                <th className="px-3 py-2 text-right">Total</th>
                              </tr>
                            </thead>
                            <tbody className="text-gray-300">
                              {offer.items?.map((item, idx) => (
                                <tr
                                  key={item.id}
                                  className="border-b border-gray-800 last:border-0"
                                >
                                  <td className="px-3 py-3">
                                    <div className="font-medium">
                                      {item.item?.name || item.bomItem?.productRole || 'Item'}
                                    </div>
                                    {item.item?.description && (
                                      <div className="text-[10px] text-gray-500 mt-1">
                                        {item.item.description}
                                      </div>
                                    )}
                                  </td>
                                  <td className="px-3 py-3 text-gray-400">
                                    {item.item?.category?.name || item.bomItem?.category || '-'}
                                  </td>
                                  <td className="px-3 py-3 text-right">
                                    {item.quantity} {item.bomItem?.unit || 'PCS'}
                                  </td>
                                  <td className="px-3 py-3 text-right">
                                    {item.unitPrice.toFixed(2)} {offer.currency}
                                  </td>
                                  <td className="px-3 py-3 text-right font-semibold">
                                    {item.totalPrice.toFixed(2)} {offer.currency}
                                  </td>
                                </tr>
                              ))}
                              <tr className="bg-gray-900/50 font-bold">
                                <td colSpan={4} className="px-3 py-3 text-right">
                                  Total:
                                </td>
                                <td className="px-3 py-3 text-right text-primary">
                                  {offer.totalPrice.toFixed(2)} {offer.currency}
                                </td>
                              </tr>
                            </tbody>
                          </table>
                        </div>
                      </div>

                      {/* Supplier Info */}
                      {offer.supplier && (
                        <div className="bg-gray-900/30 rounded-lg p-3 border border-gray-800">
                          <h4 className="text-xs font-semibold text-gray-400 mb-2">
                            Supplier Information
                          </h4>
                          <div className="grid grid-cols-2 gap-2 text-xs">
                            <div>
                              <span className="text-gray-500">Company:</span>
                              <span className="ml-2 text-gray-300">
                                {offer.supplier.companyName}
                              </span>
                            </div>
                            {offer.supplier.user?.name && (
                              <div>
                                <span className="text-gray-500">Contact:</span>
                                <span className="ml-2 text-gray-300">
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
            );
          })}
        </div>
      )}

      {/* Confirmation Dialog */}
      <Dialog open={confirmDialogOpen} onOpenChange={setConfirmDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirm Order</DialogTitle>
            <DialogDescription>
              Are you sure you want to accept this offer from{" "}
              <strong>{selectedOffer?.supplier?.companyName}</strong>?
            </DialogDescription>
          </DialogHeader>
          {selectedOffer && (
            <div className="space-y-3 py-4">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Total Price:</span>
                <span className="font-semibold">
                  {selectedOffer.totalPrice.toFixed(2)} {selectedOffer.currency}
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Delivery Time:</span>
                <span className="font-semibold">
                  {selectedOffer.deliveryEstimateDays} days
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Items:</span>
                <span className="font-semibold">
                  {selectedOffer.items?.length || 0} products
                </span>
              </div>
              <div className="mt-4 p-3 bg-blue-50 dark:bg-blue-950 rounded-lg text-sm text-blue-900 dark:text-blue-100">
                <p className="font-medium mb-1">What happens next?</p>
                <ul className="list-disc list-inside space-y-1 text-xs">
                  <li>An order will be created</li>
                  <li>The supplier will be notified</li>
                  <li>You'll be redirected to the order page</li>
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
              Cancel
            </Button>
            <Button
              onClick={handleConfirmAccept}
              disabled={acceptingOfferId !== null}
              className="bg-green-600 hover:bg-green-700"
            >
              {acceptingOfferId ? "Creating Order..." : "Confirm Order"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}


