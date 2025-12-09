"use client";

import { useEffect, useMemo, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import Image from "next/image";

function CheckoutPayContent() {
  const params = useSearchParams();
  const router = useRouter();
  const iframeUrl = useMemo(() => {
    const raw = params.get("url");
    try {
      return raw ? decodeURIComponent(raw) : null;
    } catch {
      return raw;
    }
  }, [params]);

  useEffect(() => {
    // Immediately redirect to Paymob (classic flow). If no URL, go back.
    if (iframeUrl) {
      window.location.href = iframeUrl;
    } else {
      router.replace("/checkout");
    }
  }, [iframeUrl, router]);

  return (
    <div className="mx-auto max-w-5xl py-8">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Image src="/logo.svg" alt="Brand" width={32} height={32} />
          <div className="text-sm text-muted-foreground">Secure checkout</div>
        </div>
        <div className="flex items-center gap-2 opacity-70">
          <Image src="/visa.svg" alt="Visa" width={36} height={12} />
          <Image
            src="/mastercard.svg"
            alt="Mastercard"
            width={32}
            height={20}
          />
        </div>
      </div>

      <Card className="border-border/70">
        <CardHeader>
          <CardTitle>Pay Deposit</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-muted-foreground">Redirecting to payment…</div>
          <div className="mt-4 text-xs text-muted-foreground flex items-center justify-center gap-2">
            <span>Powered by</span>
            <Image src="/paymob.svg" alt="Paymob" width={80} height={20} />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export default function CheckoutPayPage() {
  return (
    <Suspense
      fallback={<div className="mx-auto max-w-5xl py-8">Loading...</div>}
    >
      <CheckoutPayContent />
    </Suspense>
  );
}
