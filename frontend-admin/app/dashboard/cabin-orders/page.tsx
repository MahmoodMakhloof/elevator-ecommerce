"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Boxes, ChevronRight } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { apiClient } from "@/lib/api/client";

const STATUSES = ["", "PENDING", "CONFIRMED", "SHIPPED", "DELIVERED", "CANCELLED"];

const badgeVariant: Record<string, "default" | "secondary" | "outline" | "destructive"> = {
  PENDING: "secondary",
  CONFIRMED: "default",
  SHIPPED: "default",
  DELIVERED: "default",
  CANCELLED: "destructive",
};

export default function AdminCabinOrdersPage() {
  const [orders, setOrders] = useState<any[] | null>(null);
  const [status, setStatus] = useState("");

  useEffect(() => {
    apiClient
      .get("/admin/cabin/orders", { params: status ? { status } : {} })
      .then((d: any) => setOrders(d))
      .catch(() => setOrders([]));
  }, [status]);

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Boxes className="h-6 w-6 text-primary" />
        <h1 className="text-2xl font-bold">Cabin Orders</h1>
      </div>

      <div className="flex flex-wrap gap-2">
        {STATUSES.map((s) => (
          <button
            key={s || "all"}
            onClick={() => setStatus(s)}
            className={`rounded-full border px-3 py-1 text-sm ${
              status === s ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:bg-muted"
            }`}
          >
            {s || "All"}
          </button>
        ))}
      </div>

      {!orders && <p className="text-sm text-muted-foreground">Loading…</p>}
      {orders && orders.length === 0 && (
        <Card className="p-10 text-center text-sm text-muted-foreground">No cabin orders.</Card>
      )}

      <div className="space-y-3">
        {orders?.map((o) => (
          <Link key={o.id} href={`/dashboard/cabin-orders/${o.id}`}>
            <Card className="flex items-center justify-between p-4 transition-shadow hover:shadow-md">
              <div>
                <p className="font-mono text-sm font-semibold">{o.orderNumber}</p>
                <p className="text-xs text-muted-foreground">
                  {o.manufacturer?.companyName} → {o.user?.name} ·{" "}
                  {o.configSnapshot?.dimensions?.widthMm}×{o.configSnapshot?.dimensions?.depthMm}×
                  {o.configSnapshot?.dimensions?.heightMm} mm
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-sm font-semibold">
                  {o.total?.toLocaleString()} {o.currency}
                </span>
                <Badge variant={badgeVariant[o.status] ?? "secondary"}>{o.status}</Badge>
                <ChevronRight className="h-4 w-4 text-muted-foreground" />
              </div>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
