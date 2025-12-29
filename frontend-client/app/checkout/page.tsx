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

type PaymentMethod = "CASH_ON_DELIVERY" | "ONLINE";

interface DepositRequirement {
  required: boolean;
  percentage: number;
  amount: number;
  reason: string;
}

export default function CheckoutPage() {
  const router = useRouter();
  const { items, getTotal, clearCart } = useCartStore();
  const { user, token, fetchUser } = useAuthStore();
  const [mounted, setMounted] = useState(false);
  const [paymentMethod, setPaymentMethod] =
    useState<PaymentMethod>("CASH_ON_DELIVERY");
  const [loading, setLoading] = useState(false);
  const [depositReq, setDepositReq] = useState<DepositRequirement | null>(null);
  const [loadingDeposit, setLoadingDeposit] = useState(true);
  const [orderSubmitted, setOrderSubmitted] = useState(false); // Track if order was just submitted
  const [formData, setFormData] = useState({
    fullName: "",
    phone: "",
    email: "",
    street: "",
    city: "",
    governorate: "",
    postalCode: "",
  });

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
          setPaymentMethod("ONLINE");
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
      // Ensure paymentMethod is valid enum value
      const validPaymentMethod: PaymentMethod = paymentMethod === "ONLINE" ? "ONLINE" : "CASH_ON_DELIVERY";
      
      const response = await apiClient.createOrder({
        items: items.map((ci) => ({
          itemId: ci.item.id,
          quantity: ci.quantity,
        })),
        paymentMethod: validPaymentMethod,
        shippingAddress: formData,
        billingAddress: formData,
        shippingCost: 0,
        depositAmount,
        depositPercentage: depositReq?.percentage || 30,
        startPayment: depositReq?.required ? true : validPaymentMethod === "ONLINE", // Always start payment if deposit is required
        // Always include billingData when starting payment (required for payment initiation)
        billingData:
          depositReq?.required || validPaymentMethod === "ONLINE"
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
      clearCart(); // Clear cart after successful order creation

      // If payment was initiated, redirect to payment page
      if (response.iframeUrl) {
        // Redirect to payment page (will handle both dev simulation and production Paymob)
        // Use window.location.href for absolute URLs (like Paymob iframe) or router.push for relative paths
        if (response.iframeUrl.startsWith("http")) {
          window.location.href = response.iframeUrl;
        } else {
          router.push(response.iframeUrl);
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
                    {depositReq?.required ? (
                      // If deposit required, show only online payment option
                      <div className="rounded-lg border-2 border-primary bg-primary/5 p-4">
                        <div className="flex items-start gap-3">
                          <div className="rounded-full bg-primary p-1">
                            <svg className="h-4 w-4 text-primary-foreground" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                            </svg>
                          </div>
                          <div className="flex-1">
                            <h4 className="font-semibold text-foreground">
                              Pay {depositReq.percentage}% deposit now (Required)
                            </h4>
                            <p className="mt-1 text-sm text-muted-foreground">
                              {depositReq.reason || `Deposit payment of ${formatCurrency(depositReq.amount)} is required for this order.`}
                            </p>
                            <p className="mt-2 text-sm font-medium text-primary">
                              Deposit: {formatCurrency(depositReq.amount)} • Remaining on delivery: {formatCurrency(total - depositReq.amount)}
                            </p>
                          </div>
                        </div>
                      </div>
                    ) : (
                      // If no deposit required, show all payment options
                      <RadioGroup
                        value={paymentMethod}
                        onValueChange={(value: PaymentMethod) =>
                          setPaymentMethod(value)
                        }
                        className="grid gap-3 md:grid-cols-2"
                      >
                        <RadioGroupItem
                          value="CASH_ON_DELIVERY"
                          label="Cash on delivery"
                          description="Pay the full amount when shipment arrives."
                        />
                        <RadioGroupItem
                          value="ONLINE"
                          label="Pay online"
                          description="Pay securely with your credit/debit card."
                        />
                      </RadioGroup>
                    )}
                  </>
                )}
              </div>

              {!depositReq?.required && paymentMethod === "ONLINE" && (
                <Alert>
                  <InfoIcon className="h-4 w-4" />
                  <AlertDescription>
                    You can pay the full amount ({formatCurrency(total)}) online now, or choose cash on delivery to pay when your order arrives.
                  </AlertDescription>
                </Alert>
              )}
              {!depositReq?.required && paymentMethod === "CASH_ON_DELIVERY" && (
                <Alert>
                  <InfoIcon className="h-4 w-4" />
                  <AlertDescription>
                    No deposit required for this order. You can pay the full amount ({formatCurrency(total)}) when your order arrives, or choose online payment to pay now.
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
                    : paymentMethod === "ONLINE"
                      ? `Pay ${formatCurrency(total)} online` // Full payment, not deposit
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
            {depositReq?.required && (
              <>
                <div className="flex justify-between text-primary">
                  <span>
                    Required Deposit ({depositReq.percentage}%)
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
            {!depositReq?.required && paymentMethod === "ONLINE" && (
              <div className="flex justify-between text-primary">
                <span>Total to pay online</span>
                <span className="font-semibold">
                  {formatCurrency(total)}
                </span>
              </div>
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
