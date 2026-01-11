"use client";

import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Package, CheckCircle, ArrowRight } from "lucide-react";

export default function PendingAssignmentsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl md:text-4xl font-bold tracking-tight bg-gradient-to-r from-foreground to-foreground/70 bg-clip-text text-transparent">
          Order Assignments
        </h1>
        <p className="text-muted-foreground text-base md:text-lg mt-2">
          View your assigned orders
        </p>
      </div>

      <Card className="border-2">
        <CardContent className="flex flex-col items-center justify-center py-16">
          <div className="bg-green-100 dark:bg-green-900/20 rounded-full p-4 mb-6">
            <CheckCircle className="h-12 w-12 text-green-600 dark:text-green-400" />
          </div>
          <h2 className="text-2xl font-bold mb-3">Automatic Assignment Enabled</h2>
          <p className="text-center text-muted-foreground max-w-2xl mb-2">
            Orders are now automatically assigned and accepted when stock is available in your listings.
          </p>
          <p className="text-center text-muted-foreground max-w-2xl mb-8">
            You no longer need to manually accept or reject orders. All assigned orders appear in your Accepted SubOrders section.
          </p>
          <Button asChild size="lg" className="gap-2">
            <Link href="/dashboard/supplier-orders/accepted">
              <Package className="h-5 w-5" />
              View Accepted SubOrders
              <ArrowRight className="h-5 w-5" />
            </Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
