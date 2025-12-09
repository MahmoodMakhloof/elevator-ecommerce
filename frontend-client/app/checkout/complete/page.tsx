"use client";

import { useEffect, useState, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { CheckCircle2, XCircle } from "lucide-react";

function CheckoutCompleteContent() {
  const params = useSearchParams();
  const router = useRouter();
  const [result, setResult] = useState<{
    success: boolean;
    paymentId?: string;
    message?: string;
  } | null>(null);

  useEffect(() => {
    // Read payment status directly from URL parameters
    const success = params.get("success") === "true";
    const paymentId = params.get("payment");
    const message = params.get("message");

    setResult({
      success,
      paymentId: paymentId || undefined,
      message: message || undefined,
    });
  }, [params]);

  const goToOrders = () => router.push("/orders");

  return (
    <div className="mx-auto max-w-lg py-10">
      <Card className="border-border/70">
        <CardHeader>
          <CardTitle>Payment Result</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {result?.success ? (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-green-600">
                <CheckCircle2 className="h-5 w-5" />
                <span>Payment successful</span>
              </div>
              {result?.paymentId && (
                <div className="text-sm text-muted-foreground">
                  Payment ID: {result.paymentId}
                </div>
              )}
              <Button onClick={goToOrders} className="w-full">
                View my orders
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-red-600">
                <XCircle className="h-5 w-5" />
                <span>Payment failed</span>
              </div>
              <div className="text-sm text-muted-foreground">
                {result?.message || "We couldn't confirm your payment."}
              </div>
              <Button onClick={goToOrders} variant="outline" className="w-full">
                Go to my orders
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default function CheckoutCompletePage() {
  return (
    <Suspense
      fallback={<div className="mx-auto max-w-lg py-10">Loading...</div>}
    >
      <CheckoutCompleteContent />
    </Suspense>
  );
}
