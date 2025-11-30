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
import { formatCurrency } from "@/lib/utils";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { toast } from "react-hot-toast";
import { AlertCircle, InfoIcon } from "lucide-react";

type PaymentMethod = "CASH_ON_DELIVERY" | "CARD";

interface DepositRequirement {
  required: boolean;
  percentage: number;
  amount: number;
  reason: string;
}

export default function CheckoutPage() {
  const router = useRouter();
  const { items, getTotal, clearCart } = useCartStore();
  const { user } = useAuthStore();
  const [paymentMethod, setPaymentMethod] =
    useState<PaymentMethod>("CASH_ON_DELIVERY");
  const [loading, setLoading] = useState(false);
  const [depositReq, setDepositReq] = useState<DepositRequirement | null>(null);
  const [loadingDeposit, setLoadingDeposit] = useState(true);
  const [formData, setFormData] = useState({
    fullName: user?.name || "",
    phone: user?.phone || "",
    email: user?.email || "",
    street: "",
    city: "",
    governorate: "",
    postalCode: "",
  });

  useEffect(() => {
    if (!items.length) {
      router.replace("/cart");
      return;
    }
    if (!user) {
      router.push("/login?redirect=/checkout");
    }
  }, [items.length, user, router]);

  const total = getTotal();
  const depositAmount = depositReq?.amount || total * 0.3;

  // Fetch deposit requirement when total changes
  useEffect(() => {
    const fetchDepositReq = async () => {
      if (!user || total === 0) return;

      setLoadingDeposit(true);
      try {
        const result = await apiClient.calculateDeposit(total);
        setDepositReq(result);

        // If deposit is required, force CARD payment
        if (result.required) {
          setPaymentMethod("CARD");
        }
      } catch (error) {
        console.error("Failed to calculate deposit:", error);
        // Fallback to 30% default
        setDepositReq({
          required: false,
          percentage: 30,
          amount: total * 0.3,
          reason: "Default deposit calculation",
        });
      } finally {
        setLoadingDeposit(false);
      }
    };

    fetchDepositReq();
  }, [total, user]);

  if (!items.length || !user) {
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
    const toastId = toast.loading("Creating order…");
    try {
      const response = await apiClient.createOrder({
        items: items.map((ci) => ({
          itemId: ci.item.id,
          quantity: ci.quantity,
        })),
        paymentMethod,
        shippingAddress: formData,
        billingAddress: formData,
        shippingCost: 0,
        depositAmount,
        depositPercentage: depositReq?.percentage || 30,
        startPayment: paymentMethod === "CARD",
        billingData:
          paymentMethod === "CARD"
            ? {
                firstName: formData.fullName.split(" ")[0] || "Customer",
                lastName: formData.fullName.split(" ").slice(1).join(" ") || "",
                email: formData.email,
                phone: formData.phone,
                address: formData.street,
                city: formData.city,
                apartment: "1",
                floor: "1",
                building: "1",
                postalCode: formData.postalCode || "11511",
                state: formData.governorate,
              }
            : undefined,
      });

      toast.success("Order created successfully", { id: toastId });
      clearCart();

      // If payment was initiated, open embedded payment iframe page
      if (response.iframeUrl) {
        // Redirect directly to Paymob iframe (classic flow)
        if (typeof window !== "undefined") {
          window.location.href = response.iframeUrl;
        } else {
          router.replace(response.iframeUrl);
        }
      } else {
        // Surface payment errors clearly if payment couldn't start
        if (response.paymentError) {
          toast.error(
            `Payment could not start: ${response.paymentError}. Please contact support or try Cash on Delivery.`
          );
        }
        router.push("/orders");
      }
    } catch (error: any) {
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
                {loadingDeposit ? (
                  <div className="text-sm text-muted-foreground">
                    Calculating payment options...
                  </div>
                ) : (
                  <>
                    {depositReq?.required && (
                      <Alert className="mb-3 border-amber-200 bg-amber-50 dark:border-amber-900 dark:bg-amber-950">
                        <AlertCircle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                        <AlertDescription className="text-amber-800 dark:text-amber-200">
                          <strong>Deposit Required:</strong> {depositReq.reason}
                          <br />
                          You must pay a {depositReq.percentage}% deposit (
                          {formatCurrency(depositReq.amount)}) online to proceed
                          with this order.
                        </AlertDescription>
                      </Alert>
                    )}
                    <RadioGroup
                      value={paymentMethod}
                      onValueChange={(value: PaymentMethod) =>
                        setPaymentMethod(value)
                      }
                      className="grid gap-3 md:grid-cols-2"
                      disabled={depositReq?.required}
                    >
                      <RadioGroupItem
                        value="CASH_ON_DELIVERY"
                        label="Cash on delivery"
                        description={
                          depositReq?.required
                            ? "Not available for this order"
                            : "Pay the full amount when shipment arrives."
                        }
                        disabled={depositReq?.required}
                      />
                      <RadioGroupItem
                        value="CARD"
                        label={
                          depositReq?.required
                            ? `Pay ${depositReq.percentage}% deposit now`
                            : "Pay deposit online"
                        }
                        description={
                          depositReq?.required
                            ? `Required for orders ${
                                depositReq.reason.includes("100,000")
                                  ? "over 100,000 EGP"
                                  : "of this value"
                              }`
                            : "Secure the order with card. Remaining on delivery."
                        }
                      />
                    </RadioGroup>
                  </>
                )}
              </div>

              {!depositReq?.required && (
                <Alert>
                  <InfoIcon className="h-4 w-4" />
                  <AlertDescription>
                    {depositReq?.percentage ? (
                      <>
                        Optional: Pay a {depositReq.percentage}% deposit (
                        {formatCurrency(depositAmount)}) online to secure your
                        order faster. The remaining balance will be collected on
                        delivery.
                      </>
                    ) : (
                      <>
                        Orders require a 30% deposit (
                        {formatCurrency(depositAmount)}) to schedule
                        fulfillment. The remaining balance is collected from the
                        same supplier on delivery.
                      </>
                    )}
                  </AlertDescription>
                </Alert>
              )}

              <Button
                type="submit"
                size="lg"
                className="w-full"
                disabled={loading || loadingDeposit}
              >
                {loading
                  ? "Processing..."
                  : depositReq?.required
                  ? `Pay ${formatCurrency(depositAmount)} deposit now`
                  : paymentMethod === "CARD"
                  ? `Pay ${formatCurrency(depositAmount)} deposit`
                  : "Place order"}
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
            <div className="flex justify-between border-t pt-2">
              <span className="font-semibold">Total</span>
              <span className="font-semibold">{formatCurrency(total)}</span>
            </div>
            {(depositReq?.required || paymentMethod === "CARD") && (
              <>
                <div className="flex justify-between text-primary">
                  <span>
                    {depositReq?.required ? "Required " : ""}Deposit (
                    {depositReq?.percentage || 30}%)
                  </span>
                  <span className="font-semibold">
                    {formatCurrency(depositAmount)}
                  </span>
                </div>
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>Balance due on delivery</span>
                  <span>{formatCurrency(total - depositAmount)}</span>
                </div>
              </>
            )}
            {depositReq?.required && (
              <Alert className="mt-3 border-blue-200 bg-blue-50 dark:border-blue-900 dark:bg-blue-950">
                <InfoIcon className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                <AlertDescription className="text-xs text-blue-800 dark:text-blue-200">
                  After paying the deposit, your order will be confirmed and
                  suppliers will be notified to prepare your items.
                </AlertDescription>
              </Alert>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
