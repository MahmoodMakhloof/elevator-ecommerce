"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter, useParams } from "next/navigation";
import Link from "next/link";
import { apiClient } from "@/lib/api/client";
import { CabinManufacturerDetail } from "@/lib/types/cabin-manufacturer";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  ArrowLeft,
  Loader2,
  Eye,
  EyeOff,
  Power,
  BadgeCheck,
  Trash2,
} from "lucide-react";
import { toast } from "react-hot-toast";

const money = (value: string | number) =>
  new Intl.NumberFormat("en-EG", {
    style: "currency",
    currency: "EGP",
    minimumFractionDigits: 0, maximumFractionDigits: 0,
  }).format(Number(value));

export default function CabinManufacturerDetailPage() {
  const router = useRouter();
  const params = useParams();
  const id = params.id as string;

  const [factory, setFactory] = useState<CabinManufacturerDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [company, setCompany] = useState({
    companyName: "",
    description: "",
    commercialRecord: "",
    taxId: "",
  });
  const [contact, setContact] = useState({
    phone: "",
    address: "",
    city: "",
    governorate: "",
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data: CabinManufacturerDetail = await apiClient.getCabinManufacturer(id);
      setFactory(data);
      setCompany({
        companyName: data.companyName || "",
        description: data.description || "",
        commercialRecord: data.commercialRecord || "",
        taxId: data.taxId || "",
      });
      setContact({
        phone: data.phone || "",
        address: data.address || "",
        city: data.city || "",
        governorate: data.governorate || "",
      });
    } catch (error: any) {
      toast.error(
        error?.response?.data?.message || "Failed to load this cabin factory"
      );
      router.push("/dashboard/cabin-manufacturers");
    } finally {
      setLoading(false);
    }
  }, [id, router]);

  useEffect(() => {
    load();
  }, [load]);

  const save = async (data: Record<string, unknown>, successMessage: string) => {
    setSaving(true);
    try {
      await apiClient.updateCabinManufacturer(id, data);
      toast.success(successMessage);
      await load();
    } catch (error: any) {
      const raw = error?.response?.data?.message;
      toast.error(
        (Array.isArray(raw) ? raw.join(", ") : raw) || "Failed to save changes"
      );
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (
      !window.confirm(
        "Delete this cabin factory and its account? This cannot be undone."
      )
    ) {
      return;
    }
    setDeleting(true);
    try {
      await apiClient.deleteCabinManufacturer(id);
      toast.success("Cabin factory deleted");
      router.push("/dashboard/cabin-manufacturers");
    } catch (error: any) {
      // A 409 names the orders and designs that block deletion — show it verbatim.
      toast.error(
        error?.response?.data?.message || "Failed to delete this cabin factory"
      );
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!factory) return null;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Button variant="outline" size="icon" asChild>
          <Link href="/dashboard/cabin-manufacturers">
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </Button>
        <div>
          <h1 className="text-3xl font-bold">{factory.companyName}</h1>
          <p className="text-muted-foreground mt-1">
            {factory.user?.name} · {factory.user?.email}
          </p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Storefront status</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {factory.publiclyVisible ? (
              <Badge variant="outline" className="bg-green-50 text-green-700 border-green-300">
                <Eye className="h-3 w-3 mr-1" />
                Visible to customers
              </Badge>
            ) : (
              <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-300">
                <EyeOff className="h-3 w-3 mr-1" />
                Hidden from customers
              </Badge>
            )}
            <Badge variant={factory.isActive ? "default" : "secondary"}>
              {factory.isActive ? "Active" : "Inactive"}
            </Badge>
            {factory.isVerified && (
              <Badge variant="outline" className="bg-green-50 text-green-700 border-green-300">
                Verified
              </Badge>
            )}
          </div>

          {!factory.publiclyVisible && factory.visibilityBlockers.length > 0 && (
            <ul className="list-disc pl-5 text-sm text-muted-foreground">
              {factory.visibilityBlockers.map((blocker) => (
                <li key={blocker}>{blocker}</li>
              ))}
            </ul>
          )}

          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              disabled={saving}
              onClick={() =>
                save(
                  { isActive: !factory.isActive },
                  factory.isActive ? "Factory deactivated" : "Factory activated"
                )
              }
            >
              <Power className="h-4 w-4 mr-2" />
              {factory.isActive ? "Deactivate" : "Activate"}
            </Button>
            <Button
              variant="outline"
              disabled={saving}
              onClick={() =>
                save(
                  { isVerified: !factory.isVerified },
                  factory.isVerified ? "Verification removed" : "Factory verified"
                )
              }
            >
              <BadgeCheck className="h-4 w-4 mr-2" />
              {factory.isVerified ? "Unverify" : "Verify"}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Company information</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="companyName">Company name</Label>
            <Input
              id="companyName"
              value={company.companyName}
              onChange={(e) =>
                setCompany({ ...company, companyName: e.target.value })
              }
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="description">Description</Label>
            <Textarea
              id="description"
              rows={3}
              value={company.description}
              onChange={(e) =>
                setCompany({ ...company, description: e.target.value })
              }
            />
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="commercialRecord">Commercial record</Label>
              <Input
                id="commercialRecord"
                value={company.commercialRecord}
                onChange={(e) =>
                  setCompany({ ...company, commercialRecord: e.target.value })
                }
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="taxId">Tax ID</Label>
              <Input
                id="taxId"
                value={company.taxId}
                onChange={(e) => setCompany({ ...company, taxId: e.target.value })}
              />
            </div>
          </div>
          <div className="flex justify-end">
            <Button
              disabled={saving}
              onClick={() => save(company, "Company information saved")}
            >
              {saving ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : null}
              Save company info
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Contact information</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label>Owner</Label>
              <Input value={factory.user?.name || ""} disabled />
            </div>
            <div className="space-y-2">
              <Label>Account email</Label>
              <Input value={factory.user?.email || ""} disabled />
            </div>
            <div className="space-y-2">
              <Label htmlFor="phone">Phone</Label>
              <Input
                id="phone"
                value={contact.phone}
                onChange={(e) => setContact({ ...contact, phone: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="address">Address</Label>
              <Input
                id="address"
                value={contact.address}
                onChange={(e) =>
                  setContact({ ...contact, address: e.target.value })
                }
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="city">City</Label>
              <Input
                id="city"
                value={contact.city}
                onChange={(e) => setContact({ ...contact, city: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="governorate">Governorate</Label>
              <Input
                id="governorate"
                value={contact.governorate}
                onChange={(e) =>
                  setContact({ ...contact, governorate: e.target.value })
                }
              />
            </div>
          </div>
          <div className="flex justify-end">
            <Button
              disabled={saving}
              onClick={() => save(contact, "Contact information saved")}
            >
              {saving ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : null}
              Save contact info
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Catalog</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Managed by the factory in the supplier portal.
            </p>
            {(
              [
                ["Materials", factory.catalog.materials],
                ["Floors", factory.catalog.floorOptions],
                ["Door styles", factory.catalog.doorStyles],
              ] as const
            ).map(([label, entries]) => (
              <div key={label} className="space-y-1">
                <p className="text-sm font-medium">
                  {label} ({entries.length})
                </p>
                {entries.length === 0 ? (
                  <p className="text-sm text-muted-foreground">None yet.</p>
                ) : (
                  <ul className="space-y-1">
                    {entries.map((entry) => (
                      <li
                        key={entry.id}
                        className="flex items-center gap-2 text-sm text-muted-foreground"
                      >
                        <span>{entry.name}</span>
                        {entry.kind && (
                          <span className="text-xs uppercase">{entry.kind}</span>
                        )}
                        {!entry.isActive && (
                          <Badge variant="secondary" className="text-xs">
                            Inactive
                          </Badge>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Pricing</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {!factory.pricing ? (
              <p className="text-sm text-muted-foreground">
                No pricing profile — this factory cannot quote yet.
              </p>
            ) : (
              <>
                {!factory.pricing.isActive && (
                  <Badge variant="secondary">Inactive</Badge>
                )}
                <dl className="grid grid-cols-2 gap-2 text-sm">
                  <dt className="text-muted-foreground">Base price</dt>
                  <dd>{money(factory.pricing.basePrice)}</dd>
                  <dt className="text-muted-foreground">Per m³</dt>
                  <dd>{money(factory.pricing.pricePerCubicMeter)}</dd>
                  <dt className="text-muted-foreground">Per extra door</dt>
                  <dd>{money(factory.pricing.pricePerExtraDoor)}</dd>
                  <dt className="text-muted-foreground">Lead time</dt>
                  <dd>{factory.pricing.leadTimeDays} days</dd>
                  <dt className="text-muted-foreground">Currency</dt>
                  <dd>{factory.pricing.currency}</dd>
                </dl>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Recent cabin orders ({factory.counts.orders})</CardTitle>
        </CardHeader>
        <CardContent>
          {factory.recentOrders.length === 0 ? (
            <p className="text-sm text-muted-foreground">No cabin orders yet.</p>
          ) : (
            <div className="space-y-2">
              {factory.recentOrders.map((order) => (
                <Link
                  key={order.id}
                  href={`/dashboard/cabin-orders/${order.id}`}
                  className="flex flex-wrap items-center justify-between gap-3 rounded border p-3 text-sm hover:bg-muted/50"
                >
                  <span className="font-medium">
                    {order.orderNumber || order.id.slice(0, 8)}
                  </span>
                  <Badge variant="outline">{order.status}</Badge>
                  <span>{money(order.totalPrice)}</span>
                  <span className="text-muted-foreground">
                    {new Date(order.createdAt).toLocaleDateString()}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="border-destructive/40">
        <CardHeader>
          <CardTitle className="text-destructive">Danger zone</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            A factory with cabin orders or saved designs cannot be deleted —
            deactivate it instead.
          </p>
          <Button variant="destructive" onClick={remove} disabled={deleting}>
            {deleting ? (
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            ) : (
              <Trash2 className="h-4 w-4 mr-2" />
            )}
            Delete factory
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
