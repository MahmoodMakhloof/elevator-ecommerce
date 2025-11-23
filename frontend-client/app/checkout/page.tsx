"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useCartStore } from "@/lib/store/cart.store";
import { useAuthStore } from "@/lib/store/auth.store";
import { apiClient } from "@/lib/api/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { formatCurrency } from "@/lib/utils";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { toast } from "react-hot-toast";

type PaymentMethod = "CASH_ON_DELIVERY" | "CARD";

export default function CheckoutPage() {
  const router = useRouter();
  const { items, getTotal, clearCart, validateSingleTrader } = useCartStore();
  const { user } = useAuthStore();
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("CASH_ON_DELIVERY");
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    fullName: user?.name || "",
    phone: user?.phone || "",
    email: user?.email || "",
    street: "",
    city: "",
    governorate: "",
    postalCode: ""
  });

  if (!items.length) {
    router.replace("/cart");
    return null;
  }

  if (!user) {
    router.push("/login?redirect=/checkout");
    return null;
  }

  const total = getTotal();
  const depositAmount = total * 0.3;

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateSingleTrader()) return;
    setLoading(true);
    const toastId = toast.loading("Creating order…");
    try {
      await apiClient.createOrder({
        items: items.map((item) => ({
          productId: item.product.id,
          quantity: item.quantity
        })),
        paymentMethod,
        shippingAddress: formData,
        billingAddress: formData,
        shippingCost: 0,
        depositAmount,
        depositPercentage: 30
      });
      toast.success("Order created successfully", { id: toastId });
      clearCart();
      router.push("/orders");
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Failed to create order", {
        id: toastId
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid gap-8 lg:grid-cols-[2fr,1fr]">
      <Card>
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
                <Label htmlFor="governorate">Governorate</Label>
                <Input
                  id="governorate"
                  name="governorate"
                  value={formData.governorate}
                  onChange={handleChange}
                  required
                />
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
              <RadioGroup
                value={paymentMethod}
                onValueChange={(value: PaymentMethod) => setPaymentMethod(value)}
                className="grid gap-3 md:grid-cols-2"
              >
                <RadioGroupItem
                  value="CASH_ON_DELIVERY"
                  label="Cash on delivery"
                  description="Pay the remaining balance when shipment arrives."
                />
                <RadioGroupItem
                  value="CARD"
                  label="Pay deposit online"
                  description="Secure the order with card. Remaining on delivery."
                />
              </RadioGroup>
            </div>

            <Alert>
              <AlertDescription>
                Orders require a 30% deposit ({formatCurrency(depositAmount)}) to schedule
                fulfillment. The remaining balance is collected from the same supplier on
                delivery.
              </AlertDescription>
            </Alert>

            <Button type="submit" size="lg" className="w-full" disabled={loading}>
              {loading ? "Processing..." : `Pay ${formatCurrency(depositAmount)} deposit`}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card className="h-fit">
        <CardHeader>
          <CardTitle>Order summary</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <div className="space-y-2">
            {items.map((item) => (
              <div
                key={item.product.id}
                className="flex items-center justify-between border-b border-border/60 pb-2"
              >
                <span>
                  {item.product.name} × {item.quantity}
                </span>
                <span>{formatCurrency(item.product.price * item.quantity)}</span>
              </div>
            ))}
          </div>
          <div className="flex justify-between">
            <span>Total</span>
            <span className="font-semibold">{formatCurrency(total)}</span>
          </div>
          <div className="flex justify-between text-primary">
            <span>Deposit (30%)</span>
            <span className="font-semibold">{formatCurrency(depositAmount)}</span>
          </div>
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>Balance due on delivery</span>
            <span>{formatCurrency(total - depositAmount)}</span>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

