"use client";

import { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { TraderProfile } from "@/lib/types";
import { apiClient } from "@/lib/api/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  Loader2,
  ArrowLeft,
  CheckCircle2,
  XCircle,
  Edit,
  Trash2,
  Package,
  ShoppingCart,
} from "lucide-react";
import { toast } from "react-hot-toast";
import Image from "next/image";

export default function TraderDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;
  const [trader, setTrader] = useState<TraderProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [editOpen, setEditOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Edit form state
  const [editForm, setEditForm] = useState({
    companyName: "",
    description: "",
    descriptionAr: "",
    commercialRecord: "",
    taxId: "",
    address: "",
    city: "",
    governorate: "",
    phone: "",
    isVerified: false,
    customCommissionRate: "",
    creditLimit: "",
    reliabilityScore: "",
    brandAuthorizationsText: "",
  });

  useEffect(() => {
    if (id) {
      loadTrader();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const loadTrader = async () => {
    setLoading(true);
    try {
      const data = await apiClient.getTrader(id);
      setTrader(data);
      // Initialize edit form
      setEditForm({
        companyName: data.companyName || "",
        description: data.description || "",
        descriptionAr: data.descriptionAr || "",
        commercialRecord: data.commercialRecord || "",
        taxId: data.taxId || "",
        address: data.address || "",
        city: data.city || "",
        governorate: data.governorate || "",
        phone: data.user?.phone || "",
        isVerified: data.isVerified === true,
        customCommissionRate:
          data.customCommissionRate !== null &&
          data.customCommissionRate !== undefined
            ? String(data.customCommissionRate)
            : "",
        creditLimit:
          data.creditLimit !== null && data.creditLimit !== undefined
            ? String(data.creditLimit)
            : "",
        reliabilityScore:
          data.reliabilityScore !== null && data.reliabilityScore !== undefined
            ? String(data.reliabilityScore)
            : "",
        brandAuthorizationsText: (Array.isArray(data.brandAuthorizations)
          ? data.brandAuthorizations
          : []
        )
          .map((b: { brand: string }) => b.brand)
          .join("\n"),
      });
    } catch (error) {
      console.error("Error loading trader:", error);
      toast.error("Failed to load trader details");
      router.push("/dashboard/traders");
    } finally {
      setLoading(false);
    }
  };

  const handleToggleStatus = async () => {
    if (!trader) return;
    try {
      await apiClient.updateTrader(trader.id, {
        isActive: !(trader.isActive ?? true),
      });
      toast.success(
        `Trader ${
          !(trader.isActive ?? true) ? "activated" : "deactivated"
        } successfully`
      );
      loadTrader();
    } catch (error: unknown) {
      const e = error as {
        response?: { data?: { message?: string } };
        message?: string;
      };
      const message =
        e.response?.data?.message || e.message || "Failed to update trader";
      toast.error(message);
    }
  };

  const handleEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trader) return;

    const customCommissionRate =
      editForm.customCommissionRate.trim() === ""
        ? null
        : parseFloat(editForm.customCommissionRate);
    if (customCommissionRate !== null && isNaN(customCommissionRate)) {
      toast.error("Custom commission rate must be a number");
      return;
    }

    const creditLimit =
      editForm.creditLimit.trim() === ""
        ? null
        : parseFloat(editForm.creditLimit);
    if (creditLimit !== null && (isNaN(creditLimit) || creditLimit < 0)) {
      toast.error("Credit limit must be 0 or greater");
      return;
    }

    let reliabilityScore: number | undefined;
    if (editForm.reliabilityScore.trim() !== "") {
      reliabilityScore = parseFloat(editForm.reliabilityScore);
      if (
        isNaN(reliabilityScore) ||
        reliabilityScore < 0 ||
        reliabilityScore > 100
      ) {
        toast.error("Reliability score must be between 0 and 100");
        return;
      }
    }

    const existingAuthorizations = Array.isArray(trader.brandAuthorizations)
      ? trader.brandAuthorizations
      : [];
    const brandAuthorizations = editForm.brandAuthorizationsText
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line.length > 0)
      .map(
        (brand) =>
          existingAuthorizations.find((b) => b.brand === brand) || { brand }
      );

    try {
      setSaving(true);
      await apiClient.updateTrader(trader.id, {
        companyName: editForm.companyName,
        description: editForm.description,
        descriptionAr: editForm.descriptionAr,
        commercialRecord: editForm.commercialRecord,
        taxId: editForm.taxId,
        address: editForm.address,
        city: editForm.city,
        governorate: editForm.governorate,
        phone: editForm.phone,
        isVerified: editForm.isVerified,
        customCommissionRate,
        creditLimit,
        ...(reliabilityScore !== undefined ? { reliabilityScore } : {}),
        brandAuthorizations,
      });
      toast.success("Trader updated successfully");
      setEditOpen(false);
      loadTrader();
    } catch (error: unknown) {
      const e = error as {
        response?: { data?: { message?: string } };
        message?: string;
      };
      const message =
        e.response?.data?.message || e.message || "Failed to update trader";
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!trader) return;

    try {
      setDeleting(true);
      await apiClient.deleteTrader(trader.id);
      toast.success("Trader deleted successfully");
      router.push("/dashboard/traders");
    } catch (error: unknown) {
      const e = error as {
        response?: { data?: { message?: string } };
        message?: string;
      };
      const message =
        e.response?.data?.message || e.message || "Failed to delete trader";
      toast.error(message);
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!trader) {
    return (
      <div className="text-center py-12">
        <p className="text-muted-foreground text-lg">Trader not found</p>
        <Button asChild className="mt-4">
          <Link href="/dashboard/traders">Back to Traders</Link>
        </Button>
      </div>
    );
  }

  const logoUrl = trader.logo || null;
  const listingsCount = trader._count?.supplierListings || 0;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Button variant="outline" size="icon" asChild>
          <Link href="/dashboard/traders">
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </Button>
        <div className="flex-1">
          <h1 className="text-3xl md:text-4xl font-bold tracking-tight bg-gradient-to-r from-foreground to-foreground/70 bg-clip-text text-transparent">
            {trader.companyName}
          </h1>
          <p className="text-muted-foreground text-base md:text-lg mt-2">
            Trader Details
          </p>
        </div>
        <div className="flex gap-2">
          <Dialog open={editOpen} onOpenChange={setEditOpen}>
            <DialogTrigger asChild>
              <Button variant="outline">
                <Edit className="mr-2 h-4 w-4" />
                Edit
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>Edit Trader</DialogTitle>
                <DialogDescription>
                  Update trader information and company details
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleEdit} className="space-y-4">
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="companyName">Company Name *</Label>
                    <Input
                      id="companyName"
                      value={editForm.companyName}
                      onChange={(e) =>
                        setEditForm({
                          ...editForm,
                          companyName: e.target.value,
                        })
                      }
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="phone">Phone</Label>
                    <Input
                      id="phone"
                      value={editForm.phone}
                      onChange={(e) =>
                        setEditForm({ ...editForm, phone: e.target.value })
                      }
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="description">Description (English)</Label>
                  <Textarea
                    id="description"
                    value={editForm.description}
                    onChange={(e) =>
                      setEditForm({ ...editForm, description: e.target.value })
                    }
                    rows={3}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="descriptionAr">Description (Arabic)</Label>
                  <Textarea
                    id="descriptionAr"
                    value={editForm.descriptionAr}
                    onChange={(e) =>
                      setEditForm({
                        ...editForm,
                        descriptionAr: e.target.value,
                      })
                    }
                    rows={3}
                    dir="rtl"
                  />
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="city">City</Label>
                    <Input
                      id="city"
                      value={editForm.city}
                      onChange={(e) =>
                        setEditForm({ ...editForm, city: e.target.value })
                      }
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="governorate">Governorate</Label>
                    <Input
                      id="governorate"
                      value={editForm.governorate}
                      onChange={(e) =>
                        setEditForm({
                          ...editForm,
                          governorate: e.target.value,
                        })
                      }
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="address">Address</Label>
                  <Input
                    id="address"
                    value={editForm.address}
                    onChange={(e) =>
                      setEditForm({ ...editForm, address: e.target.value })
                    }
                  />
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="commercialRecord">Commercial Record</Label>
                    <Input
                      id="commercialRecord"
                      value={editForm.commercialRecord}
                      onChange={(e) =>
                        setEditForm({
                          ...editForm,
                          commercialRecord: e.target.value,
                        })
                      }
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="taxId">Tax ID</Label>
                    <Input
                      id="taxId"
                      value={editForm.taxId}
                      onChange={(e) =>
                        setEditForm({ ...editForm, taxId: e.target.value })
                      }
                    />
                  </div>
                </div>

                <div className="border-t pt-4 space-y-4">
                  <p className="text-sm font-semibold">
                    Trust & Economics
                  </p>

                  <div className="flex items-center gap-2">
                    <Checkbox
                      id="isVerified"
                      checked={editForm.isVerified}
                      onCheckedChange={(checked) =>
                        setEditForm({
                          ...editForm,
                          isVerified: checked === true,
                        })
                      }
                    />
                    <Label htmlFor="isVerified" className="cursor-pointer">
                      Verified trader
                    </Label>
                  </div>

                  <div className="grid gap-4 md:grid-cols-3">
                    <div className="space-y-2">
                      <Label htmlFor="creditLimit">Credit Limit (EGP)</Label>
                      <Input
                        id="creditLimit"
                        type="number"
                        step="1"
                        min="0"
                        value={editForm.creditLimit}
                        onChange={(e) =>
                          setEditForm({
                            ...editForm,
                            creditLimit: e.target.value,
                          })
                        }
                        placeholder="Default"
                      />
                      <p className="text-xs text-muted-foreground">
                        Empty = global default, 0 = unlimited
                      </p>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="customCommissionRate">
                        Custom Commission (%)
                      </Label>
                      <Input
                        id="customCommissionRate"
                        type="number"
                        step="0.01"
                        min="0"
                        max="100"
                        value={editForm.customCommissionRate}
                        onChange={(e) =>
                          setEditForm({
                            ...editForm,
                            customCommissionRate: e.target.value,
                          })
                        }
                        placeholder="Default"
                      />
                      <p className="text-xs text-muted-foreground">
                        Empty = global commission rate
                      </p>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="reliabilityScore">
                        Reliability Score
                      </Label>
                      <Input
                        id="reliabilityScore"
                        type="number"
                        step="1"
                        min="0"
                        max="100"
                        value={editForm.reliabilityScore}
                        onChange={(e) =>
                          setEditForm({
                            ...editForm,
                            reliabilityScore: e.target.value,
                          })
                        }
                        placeholder="0-100"
                      />
                      <p className="text-xs text-muted-foreground">
                        0-100; low scores are excluded from auto-assignment
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="brandAuthorizations">
                      Brand Authorizations
                    </Label>
                    <Textarea
                      id="brandAuthorizations"
                      value={editForm.brandAuthorizationsText}
                      onChange={(e) =>
                        setEditForm({
                          ...editForm,
                          brandAuthorizationsText: e.target.value,
                        })
                      }
                      rows={3}
                      placeholder={"Mitsubishi\nKone\nOtis"}
                    />
                    <p className="text-xs text-muted-foreground">
                      One brand per line; the trader is authorized to sell
                      these brands
                    </p>
                  </div>
                </div>

                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setEditOpen(false)}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" disabled={saving}>
                    {saving ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Saving...
                      </>
                    ) : (
                      "Save Changes"
                    )}
                  </Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>

          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="destructive">
                <Trash2 className="mr-2 h-4 w-4" />
                Delete
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
                <AlertDialogDescription>
                  This action cannot be undone. This will permanently delete the
                  trader account and remove all associated data from our
                  servers.
                  {listingsCount > 0 && (
                    <span className="block mt-3 p-3 bg-destructive/10 border border-destructive/20 rounded-md">
                      <span className="font-semibold text-destructive block mb-1">
                        ⚠️ This will also delete:
                      </span>
                      <ul className="text-sm space-y-1 ml-4 list-disc">
                        <li>
                          {listingsCount} supplier listing
                          {listingsCount !== 1 ? "s" : ""}
                        </li>
                        <li>All associated reviews and ratings</li>
                        <li>Trader profile and user account</li>
                      </ul>
                    </span>
                  )}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  onClick={handleDelete}
                  disabled={deleting}
                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                >
                  {deleting ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Deleting...
                    </>
                  ) : (
                    "Delete Trader"
                  )}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        <Card className="border-2 shadow-lg">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Package className="h-5 w-5" />
              Listings
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold">{listingsCount}</p>
            <p className="text-sm text-muted-foreground">Total listings</p>
          </CardContent>
        </Card>

        <Card className="border-2 shadow-lg">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShoppingCart className="h-5 w-5" />
              Reviews
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold">{trader._count?.reviews || 0}</p>
            <p className="text-sm text-muted-foreground">Total reviews</p>
          </CardContent>
        </Card>

        <Card className="border-2 shadow-lg">
          <CardHeader>
            <CardTitle>Status</CardTitle>
          </CardHeader>
          <CardContent>
            <Badge
              variant={trader.isActive !== false ? "default" : "secondary"}
              className="text-sm"
            >
              {trader.isActive !== false ? "Active" : "Inactive"}
            </Badge>
            {trader.isVerified && (
              <Badge variant="outline" className="bg-green-50 ml-2">
                Verified
              </Badge>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card className="border-2 shadow-lg">
          <CardHeader>
            <CardTitle>Company Information</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {logoUrl && (
              <div className="relative h-32 w-32 rounded-lg overflow-hidden border-2 border-primary/20 bg-muted">
                {logoUrl.startsWith("http") || logoUrl.startsWith("/") ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={logoUrl}
                    alt={trader.companyName}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <Image
                    src={logoUrl}
                    alt={trader.companyName}
                    fill
                    className="object-cover"
                    unoptimized
                  />
                )}
              </div>
            )}
            <div>
              <p className="text-sm text-muted-foreground">Company Name</p>
              <p className="font-medium">{trader.companyName}</p>
            </div>
            {trader.description && (
              <div>
                <p className="text-sm text-muted-foreground">Description</p>
                <p className="font-medium">{trader.description}</p>
              </div>
            )}
            <div className="flex items-center gap-2">
              <Badge
                variant={trader.isActive !== false ? "default" : "secondary"}
              >
                {trader.isActive !== false ? "Active" : "Inactive"}
              </Badge>
              {trader.isVerified && (
                <Badge variant="outline" className="bg-green-50">
                  Verified
                </Badge>
              )}
            </div>
            {trader.descriptionAr && (
              <div>
                <p className="text-sm text-muted-foreground">
                  Description (Arabic)
                </p>
                <p className="font-medium" dir="rtl">
                  {trader.descriptionAr}
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border-2 shadow-lg">
          <CardHeader>
            <CardTitle>Contact Information</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <p className="text-sm text-muted-foreground">Owner Name</p>
              <p className="font-medium">{trader.user?.name}</p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Email</p>
              <p className="font-medium">{trader.user?.email}</p>
            </div>
            {trader.user?.phone && (
              <div>
                <p className="text-sm text-muted-foreground">Phone</p>
                <p className="font-medium">{trader.user.phone}</p>
              </div>
            )}
            {trader.address && (
              <div>
                <p className="text-sm text-muted-foreground">Address</p>
                <p className="font-medium">{trader.address}</p>
              </div>
            )}
            {(trader.city || trader.governorate) && (
              <div>
                <p className="text-sm text-muted-foreground">Location</p>
                <p className="font-medium">
                  {trader.city}
                  {trader.city && trader.governorate && ", "}
                  {trader.governorate}
                </p>
              </div>
            )}
            {trader.commercialRecord && (
              <div>
                <p className="text-sm text-muted-foreground">
                  Commercial Record
                </p>
                <p className="font-medium">{trader.commercialRecord}</p>
              </div>
            )}
            {trader.taxId && (
              <div>
                <p className="text-sm text-muted-foreground">Tax ID</p>
                <p className="font-medium">{trader.taxId}</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Supplier Listings */}
      {trader.supplierListings && trader.supplierListings.length > 0 && (
        <Card className="border-2 shadow-lg">
          <CardHeader>
            <CardTitle>
              Supplier Listings ({trader.supplierListings.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {trader.supplierListings.map((listing: any) => (
                <div
                  key={listing.id}
                  className="flex items-center justify-between p-3 border rounded-lg hover:bg-muted/50"
                >
                  <div className="flex-1">
                    <p className="font-medium">{listing.item?.name}</p>
                    <p className="text-sm text-muted-foreground">
                      {listing.item?.category?.name} • Price:{" "}
                      {listing.supplierPrice?.toLocaleString()} EGP
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge
                      variant={
                        listing.status === "ACTIVE" ? "default" : "secondary"
                      }
                    >
                      {listing.status}
                    </Badge>
                    {listing.stock !== null && (
                      <span className="text-sm text-muted-foreground">
                        Stock: {listing.stock}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      <Card className="border-2 shadow-lg">
        <CardHeader>
          <CardTitle>Actions</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex gap-2 flex-wrap">
            <Button variant="outline" onClick={handleToggleStatus}>
              {trader.isActive !== false ? (
                <>
                  <XCircle className="mr-2 h-4 w-4" />
                  Deactivate Trader
                </>
              ) : (
                <>
                  <CheckCircle2 className="mr-2 h-4 w-4" />
                  Activate Trader
                </>
              )}
            </Button>
            <Button variant="outline" asChild>
              <Link href={`/dashboard/items?traderId=${trader.id}`}>
                View All Items
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
