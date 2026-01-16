"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useCartStore } from "@/lib/store/cart.store";
import { useAuthStore } from "@/lib/store/auth.store";
import { apiClient } from "@/lib/api/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatCurrency } from "@/lib/utils";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { toast } from "react-hot-toast";
import { InfoIcon } from "lucide-react";

type PaymentMethod = "CASH_ON_DELIVERY";

export default function CheckoutPage() {
  const router = useRouter();
  const { items, getTotal, clearCart } = useCartStore();
  const { user, token, fetchUser } = useAuthStore();
  const [mounted, setMounted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [orderSubmitted, setOrderSubmitted] = useState(false); // Track if order was just submitted
  const [formData, setFormData] = useState({
    fullName: "",
    phone: "",
    email: "",
    street: "",
    city: "",
    governorate: "",
    postalCode: "",
    destinationSectionId: "",
  });
  const [sections, setSections] = useState<Array<{ id: string; name: string; nameAr?: string }>>([]);
  const [shippingCost, setShippingCost] = useState<number | null>(null);
  const [loadingShipping, setLoadingShipping] = useState(false);

  // Update form data when user is loaded
  useEffect(() => {
    if (user) {
      setFormData((prev) => ({
        ...prev,
        fullName: user.name || prev.fullName,
        phone: user.phone || prev.phone,
        email: user.email || prev.email,
      }));
    }
  }, [user]);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Load sections (Egypt governorates)
  useEffect(() => {
    const loadSections = async () => {
      try {
        // Try to get all sections first (simpler)
        const allSections = await apiClient.getSections();
        // Filter for Egypt sections (should be all if only Egypt exists)
        setSections(allSections);
      } catch (error) {
        console.error("Failed to load sections:", error);
        // Fallback: try to get by country if we can get country list
        try {
          const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4422/api/v1';
          const response = await fetch(`${apiUrl}/sections/countries/all`);
          if (response.ok) {
            const countries = await response.json();
            if (Array.isArray(countries)) {
              const egypt = countries.find((c: any) => c.code === "EG");
              if (egypt) {
                const sectionsData = await apiClient.getSectionsByCountry(egypt.id);
                setSections(sectionsData);
              }
            }
          }
        } catch (fallbackError) {
          console.error("Failed to load sections (fallback):", fallbackError);
        }
      }
    };
    loadSections();
  }, []);

  // Calculate shipping cost when section or items change
  useEffect(() => {
    if (formData.destinationSectionId && items.length > 0 && mounted) {
      const calculateShipping = async () => {
        setLoadingShipping(true);
        try {
          const result = await apiClient.estimateOrderShippingCost({
            items: items.map((ci) => ({
              itemId: ci.item.id,
              quantity: ci.quantity,
            })),
            destinationSectionId: formData.destinationSectionId,
          });
          setShippingCost(result.cost || 0);
        } catch (error) {
          console.error("Failed to calculate shipping cost:", error);
          setShippingCost(0);
        } finally {
          setLoadingShipping(false);
        }
      };
      calculateShipping();
    } else {
      setShippingCost(null);
    }
  }, [formData.destinationSectionId, items, mounted]);

  // Wait for hydration before checking auth/items
  useEffect(() => {
    if (!mounted) return;
    
    // Check if user is logged in (check token first)
    if (!token) {
      router.push("/login?redirect=/checkout");
      return;
    }

    // If token exists but no user, try to fetch user
    if (token && !user) {
      fetchUser().catch(() => {
        router.push("/login?redirect=/checkout");
      });
      return;
    }

    // Check if cart is empty (only after mounted and user is loaded)
    // Don't redirect if order was just submitted (cart will be cleared)
    if (user && items.length === 0 && !orderSubmitted) {
      router.replace("/cart");
      return;
    }
  }, [mounted, items.length, user, token, router, fetchUser, orderSubmitted]);

  const subtotal = getTotal();
  const finalTotal = subtotal + (shippingCost || 0);

  // Show loading while hydrating
  if (!mounted) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="text-muted-foreground">Loading...</div>
      </div>
    );
  }

  // Show loading while checking auth or if cart is empty
  if (!token || (token && !user) || items.length === 0) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="text-muted-foreground">Loading...</div>
      </div>
    );
  }

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setOrderSubmitted(true); // Mark that order is being submitted
    const toastId = toast.loading("Creating order…");
    try {
      const response = await apiClient.createOrder({
        items: items.map((ci) => ({
          itemId: ci.item.id,
          quantity: ci.quantity,
        })),
        paymentMethod: "CASH_ON_DELIVERY",
        shippingAddress: formData,
        billingAddress: formData,
        shippingCost: shippingCost || 0,
        destinationSectionId: formData.destinationSectionId || undefined,
      });

      toast.success("Order created successfully", { id: toastId });
      clearCart(); // Clear cart after successful order creation
      router.push("/orders");
    } catch (error: any) {
      setOrderSubmitted(false); // Reset flag on error
      toast.error(error?.response?.data?.message || "Failed to create order", {
        id: toastId,
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold sm:text-3xl">Checkout</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Complete your order with secure payment
        </p>
      </div>

      <div className="grid gap-6 lg:gap-8 xl:grid-cols-[1fr,400px]">
        <Card className="border-border/70">
          <CardHeader>
            <CardTitle>Shipping information</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <Label htmlFor="fullName">Full name</Label>
                  <Input
                    id="fullName"
                    name="fullName"
                    value={formData.fullName}
                    onChange={handleChange}
                    required
                  />
                </div>
                <div>
                  <Label htmlFor="phone">Phone</Label>
                  <Input
                    id="phone"
                    name="phone"
                    value={formData.phone}
                    onChange={handleChange}
                    required
                  />
                </div>
              </div>
              <div>
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  name="email"
                  type="email"
                  value={formData.email}
                  onChange={handleChange}
                  required
                />
              </div>
              <div>
                <Label htmlFor="street">Street</Label>
                <Input
                  id="street"
                  name="street"
                  value={formData.street}
                  onChange={handleChange}
                  required
                />
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <Label htmlFor="city">City</Label>
                  <Input
                    id="city"
                    name="city"
                    value={formData.city}
                    onChange={handleChange}
                    required
                  />
                </div>
                <div>
                  <Label htmlFor="destinationSectionId">Governorate / Section</Label>
                  <Select
                    value={formData.destinationSectionId}
                    onValueChange={(value) => {
                      const selectedSection = sections.find((s) => s.id === value);
                      setFormData((prev) => ({
                        ...prev,
                        destinationSectionId: value,
                        governorate: selectedSection?.name || prev.governorate,
                      }));
                    }}
                    required
                  >
                    <SelectTrigger id="destinationSectionId">
                      <SelectValue placeholder="Select governorate" />
                    </SelectTrigger>
                    <SelectContent>
                      {sections.map((section) => (
                        <SelectItem key={section.id} value={section.id}>
                          {section.nameAr || section.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div>
                <Label htmlFor="postalCode">Postal code</Label>
                <Input
                  id="postalCode"
                  name="postalCode"
                  value={formData.postalCode}
                  onChange={handleChange}
                />
              </div>

              <div className="space-y-2">
                <Label>Payment method</Label>
                <Alert>
                  <InfoIcon className="h-4 w-4" />
                  <AlertDescription>
                    Payment will be collected when your order arrives
                  </AlertDescription>
                </Alert>
              </div>

              <Button
                type="submit"
                size="lg"
                className="w-full"
                disabled={loading}
              >
                {loading ? "Processing..." : "Place order"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="h-fit border-border/70 lg:sticky lg:top-4">
          <CardHeader>
            <CardTitle>Order summary</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="space-y-2">
              {items.map((ci) => (
                <div
                  key={ci.item.id}
                  className="flex items-center justify-between border-b border-border/60 pb-2"
                >
                  <span>
                    {ci.item.name} × {ci.quantity}
                  </span>
                  <span>
                    {formatCurrency(
                      (ci.price || ci.item.finalPrice || 0) * ci.quantity
                    )}
                  </span>
                </div>
              ))}
            </div>
            <div className="space-y-2 border-t pt-2">
              <div className="flex justify-between text-sm">
                <span>Subtotal</span>
                <span>{formatCurrency(subtotal)}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span>Shipping</span>
                <span>
                  {loadingShipping ? (
                    <span className="text-muted-foreground">Calculating...</span>
                  ) : shippingCost !== null ? (
                    formatCurrency(shippingCost)
                  ) : (
                    <span className="text-muted-foreground">Select governorate</span>
                  )}
                </span>
              </div>
              <div className="flex justify-between border-t pt-2">
                <span className="font-semibold">Total</span>
                <span className="font-semibold">
                  {shippingCost !== null ? formatCurrency(finalTotal) : formatCurrency(subtotal)}
                </span>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
