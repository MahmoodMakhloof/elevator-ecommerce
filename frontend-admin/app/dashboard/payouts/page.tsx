"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ArrowRightLeft } from "lucide-react";

// Deprecated: payouts are handled via Financial Transfers (PAYOUT/PAYIN).
export default function PayoutsPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/dashboard/financial-transfers");
  }, [router]);

  return (
    <div className="flex items-center justify-center min-h-[400px]">
      <Card className="max-w-xl w-full">
        <CardHeader>
          <CardTitle>Payouts moved to Financial Transfers</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">
            Use Financial Transfers for all trader settlements (PAYOUT/PAYIN). This page will redirect
            you automatically.
          </p>
          <Button className="gap-2" onClick={() => router.push("/dashboard/financial-transfers")}>
            <ArrowRightLeft className="h-4 w-4" />
            Go to Financial Transfers
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}





