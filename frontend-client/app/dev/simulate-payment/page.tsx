"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { apiClient } from "@/lib/api/client";
import { toast } from "react-hot-toast";
import { CheckCircle2, XCircle, Loader2 } from "lucide-react";

// Only show this page in development
if (process.env.NODE_ENV === "production") {
  // This will be caught by Next.js and show 404 in production
}

export default function SimulatePaymentPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [paymentId, setPaymentId] = useState(searchParams.get("paymentId") || "");
  const [orderId, setOrderId] = useState(searchParams.get("orderId") || "");
  const [paymentStatus, setPaymentStatus] = useState<"success" | "failed">("success");
  const [loading, setLoading] = useState(false);
  const [payments, setPayments] = useState<any[]>([]);
  const [loadingPayments, setLoadingPayments] = useState(false);
  const [autoSimulated, setAutoSimulated] = useState(false);

  // Only allow in development
  useEffect(() => {
    if (process.env.NODE_ENV === "production") {
      router.push("/");
      return;
    }
  }, [router]);

  const handleSimulateWithId = useCallback(async (id: string, auto: boolean = false): Promise<void> => {
    if (!id) {
      if (!auto) {
        toast.error("Please enter a payment ID or select an order");
      }
      return;
    }

    setLoading(true);
    try {
      const apiBase =
        process.env.NEXT_PUBLIC_API_URL || "http://localhost:4422/api/v1";

      // Simulate webhook - this will process the payment
      const response = await fetch(`${apiBase}/payments/simulate-webhook`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          paymentId: id,
          success: paymentStatus === "success",
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Failed to simulate payment");
      }

      if (!auto) {
        toast.success(
          `Payment simulated as ${paymentStatus === "success" ? "successful" : "failed"}`
        );
      }

      // Small delay for better UX
      await new Promise((resolve) => setTimeout(resolve, 500));

      // Redirect based on status (same as Paymob callback flow)
      if (paymentStatus === "success") {
        router.push(
          `/checkout/complete?success=true&payment=${id}&orderId=${data.orderId || orderId}`
        );
      } else {
        router.push(
          `/checkout/complete?success=false&payment=${id}&message=Payment+failed`
        );
      }
    } catch (error: any) {
      console.error("Error simulating payment:", error);
      if (!auto) {
        toast.error(error.message || "Failed to simulate payment");
      } else {
        // If auto-simulate fails, show the page so user can manually retry
        setLoading(false);
      }
    }
  }, [paymentStatus, orderId, router]);

  // Fetch payments for order if orderId is provided
  useEffect(() => {
    const fetchPayments = async () => {
      if (!orderId) {
        setPayments([]);
        return;
      }

      setLoadingPayments(true);
      try {
        // Get order to find payments using apiClient
        const order = await apiClient.getOrder(orderId);
        // Payments are included in order response
        if ((order as any).payments && Array.isArray((order as any).payments)) {
          setPayments((order as any).payments);
          // Auto-select first pending payment
          const pendingPayment = (order as any).payments.find(
            (p: any) => p.status === "PENDING"
          );
          if (pendingPayment) {
            setPaymentId(pendingPayment.id);
          }
        }
      } catch (error: any) {
        console.error("Error fetching payments:", error);
        // Don't show error toast if order not found (user might be typing)
        if (error?.response?.status !== 404) {
          toast.error("Failed to load payments for order");
        }
      } finally {
        setLoadingPayments(false);
      }
    };

    fetchPayments();
  }, [orderId]);

  // Auto-simulate payment if paymentId is provided in URL (direct redirect from payment flow)
  useEffect(() => {
    const urlPaymentId = searchParams.get("paymentId");
    if (urlPaymentId && !autoSimulated && !loading) {
      setPaymentId(urlPaymentId);
      setAutoSimulated(true);
      // Small delay to ensure UI is rendered and state is set
      const timer = setTimeout(() => {
        // Use urlPaymentId directly in case state hasn't updated yet
        handleSimulateWithId(urlPaymentId, true);
      }, 1000);
      return () => clearTimeout(timer);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, autoSimulated, loading]);

  const handleSimulate = async (auto: boolean = false): Promise<void> => {
    return handleSimulateWithId(paymentId, auto);
  };

  // Hide in production
  if (process.env.NODE_ENV === "production") {
    return null;
  }

  return (
    <div className="max-w-2xl mx-auto py-10 px-4">
      <Card className="border-yellow-500/50 bg-yellow-50/50 dark:bg-yellow-950/20">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <span className="text-yellow-600">🔧 DEV ONLY</span>
            Simulate Payment
          </CardTitle>
          <CardDescription>
            This page is only available in development environment
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Order ID Input */}
          <div className="space-y-2">
            <Label htmlFor="orderId">Order ID (optional - to load payments)</Label>
            <Input
              id="orderId"
              value={orderId}
              onChange={(e) => setOrderId(e.target.value)}
              placeholder="Enter order ID to load payments"
            />
          </div>

          {/* Payments List */}
          {loadingPayments && (
            <div className="flex items-center justify-center py-4">
              <Loader2 className="h-5 w-5 animate-spin" />
            </div>
          )}

          {payments.length > 0 && (
            <div className="space-y-2">
              <Label>Available Payments</Label>
              <div className="space-y-2 border rounded-lg p-4">
                {payments.map((payment: any) => (
                  <div
                    key={payment.id}
                    className={`p-3 rounded border cursor-pointer transition-colors ${
                      paymentId === payment.id
                        ? "border-primary bg-primary/5"
                        : "border-border hover:bg-accent/50"
                    }`}
                    onClick={() => setPaymentId(payment.id)}
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="font-medium">{payment.id.slice(-8)}</p>
                        <p className="text-sm text-muted-foreground">
                          Status: {payment.status} | Amount: {payment.amount} EGP
                        </p>
                      </div>
                      {paymentId === payment.id && (
                        <CheckCircle2 className="h-5 w-5 text-primary" />
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Payment ID Input */}
          <div className="space-y-2">
            <Label htmlFor="paymentId">Payment ID *</Label>
            <Input
              id="paymentId"
              value={paymentId}
              onChange={(e) => setPaymentId(e.target.value)}
              placeholder="Enter payment ID"
              required
            />
            {payments.length === 0 && (
              <p className="text-sm text-muted-foreground">
                Enter order ID above to load payments, or enter payment ID directly
              </p>
            )}
          </div>

          {/* Payment Status Selection */}
          <div className="space-y-3">
            <Label>Payment Result</Label>
            <RadioGroup
              value={paymentStatus}
              onValueChange={(value) =>
                setPaymentStatus(value as "success" | "failed")
              }
              className="space-y-2"
            >
              <div className="flex items-center gap-3">
                <RadioGroupItem value="success" id="success" />
                <Label
                  htmlFor="success"
                  className="flex items-center gap-2 cursor-pointer flex-1"
                >
                  <CheckCircle2 className="h-5 w-5 text-green-600" />
                  <span>Payment Successful</span>
                </Label>
              </div>
              <div className="flex items-center gap-3">
                <RadioGroupItem value="failed" id="failed" />
                <Label
                  htmlFor="failed"
                  className="flex items-center gap-2 cursor-pointer flex-1"
                >
                  <XCircle className="h-5 w-5 text-red-600" />
                  <span>Payment Failed</span>
                </Label>
              </div>
            </RadioGroup>
          </div>

          {/* Auto-simulate notice */}
          {loading && paymentId && (
            <div className="p-4 bg-blue-50 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-800 rounded-lg">
              <div className="flex items-center gap-2">
                <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
                <span className="text-sm text-blue-900 dark:text-blue-100">
                  Processing payment simulation...
                </span>
              </div>
            </div>
          )}

          {/* Action Button */}
          <Button
            onClick={() => handleSimulate(false)}
            disabled={loading || !paymentId}
            className="w-full"
            size="lg"
          >
            {loading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Simulating...
              </>
            ) : (
              `Simulate ${paymentStatus === "success" ? "Successful" : "Failed"} Payment`
            )}
          </Button>

          <div className="text-sm text-muted-foreground space-y-1">
            <p>
              <strong>How it works:</strong>
            </p>
            <ul className="list-disc list-inside space-y-1 ml-2">
              <li>Enter an order ID to load and select a payment</li>
              <li>Or enter a payment ID directly</li>
              <li>Choose success or failure</li>
              <li>Click simulate to trigger webhook and redirect</li>
            </ul>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
