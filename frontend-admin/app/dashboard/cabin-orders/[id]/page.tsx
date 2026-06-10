"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Package } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { apiClient } from "@/lib/api/client";

const badgeVariant: Record<string, "default" | "secondary" | "outline" | "destructive"> = {
  PENDING: "secondary",
  CONFIRMED: "default",
  SHIPPED: "default",
  DELIVERED: "default",
  CANCELLED: "destructive",
};

function swatchColor(name = ""): string {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 360;
  return `hsl(${h}, 20%, 60%)`;
}

function MiniPlan({ snap }: { snap: any }) {
  const d = snap?.dimensions;
  if (!d) return null;
  const VB = 220;
  const pad = 28;
  const scale = Math.min((VB - pad * 2) / d.widthMm, (VB - pad * 2) / d.depthMm);
  const w = d.widthMm * scale;
  const h = d.depthMm * scale;
  const ox = (VB - w) / 2;
  const oy = (VB - h) / 2;
  const doors: any[] = snap?.doorPlacements ?? [];
  return (
    <svg viewBox={`0 0 ${VB} ${VB}`} className="h-44 w-44">
      <rect x={ox} y={oy} width={w} height={h} className="fill-muted/40 stroke-foreground/60" strokeWidth={2} rx={2} />
      {doors.map((dr, i) => {
        const len = dr.wall === "FRONT" || dr.wall === "BACK" ? d.widthMm : d.depthMm;
        const off = Math.min(dr.offsetMm, len - dr.widthMm) * scale;
        const wpx = dr.widthMm * scale;
        let x1 = ox, y1 = oy, x2 = ox, y2 = oy;
        if (dr.wall === "FRONT") { x1 = ox + off; y1 = oy + h; x2 = ox + off + wpx; y2 = oy + h; }
        else if (dr.wall === "BACK") { x1 = ox + off; y1 = oy; x2 = ox + off + wpx; y2 = oy; }
        else if (dr.wall === "LEFT") { x1 = ox; y1 = oy + off; x2 = ox; y2 = oy + off + wpx; }
        else { x1 = ox + w; y1 = oy + off; x2 = ox + w; y2 = oy + off + wpx; }
        return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} className="stroke-primary" strokeWidth={5} strokeLinecap="round" />;
      })}
    </svg>
  );
}

export default function AdminCabinOrderDetail() {
  const params = useParams();
  const id = params?.id as string;
  const [order, setOrder] = useState<any | null>(null);

  useEffect(() => {
    if (id) apiClient.get(`/admin/cabin/orders/${id}`).then(setOrder).catch(() => setOrder(null));
  }, [id]);

  if (!order) return <p className="text-sm text-muted-foreground">Loading…</p>;

  const snap = order.configSnapshot ?? {};
  const sel = snap.selections ?? {};
  const rows: Array<[string, any]> = [
    ["Wall", sel.wall],
    ["Ceiling", sel.ceiling],
    ["Floor / Marble", sel.floor],
    ["Door style", sel.doorStyle],
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Link href="/dashboard/cabin-orders" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" /> Back
        </Link>
        <Badge variant={badgeVariant[order.status] ?? "secondary"}>{order.status}</Badge>
      </div>

      <Card className="grid gap-4 p-5 sm:grid-cols-4">
        <div>
          <p className="text-xs text-muted-foreground">Order #</p>
          <p className="font-mono font-semibold">{order.orderNumber}</p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Manufacturer</p>
          <p className="text-sm font-medium">{order.manufacturer?.companyName}</p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Customer</p>
          <p className="text-sm font-medium">{order.user?.name}</p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Total / Net</p>
          <p className="text-sm font-semibold">
            {order.total?.toLocaleString()} {order.currency}
          </p>
          <p className="text-xs text-muted-foreground">
            net {order.manufacturerPrice?.toLocaleString()} · markup {order.platformMarkup?.toLocaleString()}
          </p>
        </div>
      </Card>

      <Card className="p-5">
        <div className="mb-4 flex items-center gap-2 text-sm font-semibold">
          <Package className="h-4 w-4 text-primary" /> Design details
        </div>
        <div className="grid gap-5 md:grid-cols-2">
          <div className="flex flex-col items-center gap-2">
            <MiniPlan snap={snap} />
            <p className="text-sm font-medium">
              {snap.dimensions?.widthMm} × {snap.dimensions?.depthMm} × {snap.dimensions?.heightMm} mm
            </p>
            <p className="text-xs text-muted-foreground">{(snap.doorPlacements ?? []).length} door(s)</p>
          </div>
          <dl className="divide-y rounded-lg border">
            {rows.map(([k, s]) => (
              <div key={k} className="flex items-center justify-between gap-3 px-3 py-2">
                <dt className="text-xs text-muted-foreground">{k}</dt>
                <dd className="flex items-center gap-2 text-sm font-medium">
                  {s && <span className="h-4 w-4 rounded border" style={{ backgroundColor: swatchColor(s.name) }} />}
                  <span>{s?.name ?? "—"}</span>
                  {s?.price ? <span className="text-xs text-muted-foreground">+{s.price.toLocaleString()}</span> : null}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </Card>
    </div>
  );
}
