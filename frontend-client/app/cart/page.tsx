"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useCartStore } from "@/lib/store/cart.store";
import { useAuthStore } from "@/lib/store/auth.store";
import { apiClient } from "@/lib/api/client";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardFooter,
} from "@/components/ui/card";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { formatCurrency } from "@/lib/utils";
import { Trash2, ShoppingBag, Store } from "lucide-react";

interface DepositRequirement {
  required: boolean;
  percentage: number;
  amount: number;
  reason: string;
}

export default function CartPage() {
  const router = useRouter();
  const [mounted, setMounted] = useState(false);
  const { items, removeItem, updateQuantity, clearCart, getTotal, error } =
    useCartStore();
  const { user } = useAuthStore();
  const [depositReq, setDepositReq] = useState<DepositRequirement | null>(null);
  const [loadingDeposit, setLoadingDeposit] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Calculate total from items to ensure reactivity
  const total = useMemo(() => {
    return items.reduce(
      (sum, cartItem) => sum + cartItem.price * cartItem.quantity,
      0
    );
  }, [items]);

  // Calculate deposit amount and percentage reactively - update immediately when total changes
  const depositPercentage = useMemo(() => {
    return depositReq?.percentage ?? 30;
  }, [depositReq]);

  const depositAmount = useMemo(() => {
    // Calculate deposit based on current total and percentage (updates immediately)
    if (depositReq?.amount !== undefined && depositReq?.percentage !== undefined) {
      // Use the amount from API if available
      return depositReq.amount;
    }
    // Fallback: calculate locally based on percentage
    return total * (depositPercentage / 100);
  }, [depositReq, total, depositPercentage]);

  // Fetch deposit requirement when total changes - recalculate immediately when quantity changes
  useEffect(() => {
    const fetchDepositReq = async () => {
      if (!user || total === 0) {
        // Fallback to 30% default if no user or empty cart - update immediately
        setDepositReq({
          required: false,
          percentage: 30,
          amount: total * 0.3,
          reason: "Default deposit calculation",
        });
        return;
      }

      // Update deposit immediately with default calculation while API call is in progress
      setDepositReq((prev) => ({
        ...prev,
        amount: total * ((prev?.percentage ?? 30) / 100),
      }));

      setLoadingDeposit(true);
      try {
        const result = await apiClient.calculateDeposit(total);
        setDepositReq(result);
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

  // Prevent hydration mismatch
  if (!mounted) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="text-muted-foreground">Loading cart...</div>
      </div>
    );
  }

  const handleCheckout = () => {
    if (!user) {
      router.push("/login?redirect=/checkout");
      return;
    }
    router.push("/checkout");
  };

  if (items.length === 0) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center text-center">
        <div className="rounded-3xl border border-dashed border-border/70 p-12">
          <ShoppingBag className="mx-auto mb-4 h-14 w-14 text-primary" />
          <h1 className="text-3xl font-semibold">Your cart is empty</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Explore items from certified suppliers and add them here.
          </p>
          <Button className="mt-6" asChild>
            <Link href="/items">Browse catalog</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold sm:text-3xl">Shopping cart</h1>
        <Badge variant="outline" className="text-sm">
          {items.length} {items.length === 1 ? "item" : "items"}
        </Badge>
      </div>

      <div className="grid gap-6 lg:gap-8 xl:grid-cols-[1fr,400px]">
        <div className="space-y-4">
          {items.map((cartItem) => (
            <Card key={cartItem.item.id} className="border border-border/70">
              <CardContent className="flex flex-col gap-4 p-4 sm:flex-row">
                <div className="relative h-32 w-full overflow-hidden rounded-2xl bg-muted sm:w-40">
                  <Image
                    src={
                      cartItem.item.images?.[0] || "/placeholder-product.svg"
                    }
                    alt={cartItem.item.name}
                    fill
                    className="object-cover"
                  />
                </div>
                <div className="flex flex-1 flex-col gap-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="text-lg font-semibold">
                        {cartItem.item.name}
                      </h3>
                      <p className="text-sm text-muted-foreground">
                        {cartItem.item.description?.slice(0, 90)}
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => removeItem(cartItem.item.id)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
                    {cartItem.selectedSupplierId && (
                      <Badge variant="outline" className="gap-1">
                        <Store className="h-3 w-3" /> Supplier:{" "}
                        {cartItem.selectedSupplierId}
                      </Badge>
                    )}
                    <span>
                      Qty:
                      <input
                        type="number"
                        min={1}
                        value={cartItem.quantity}
                        onChange={(e) => {
                          const value = Number(e.target.value);
                          // Only update if value is valid and >= 1
                          if (value >= 1 && !isNaN(value)) {
                            updateQuantity(cartItem.item.id, value);
                          }
                        }}
                        onBlur={(e) => {
                          // Ensure value is at least 1 on blur
                          const value = Number(e.target.value);
                          if (value < 1 || isNaN(value)) {
                            updateQuantity(cartItem.item.id, 1);
                          }
                        }}
                        className="ml-2 w-16 rounded-xl border border-border bg-transparent px-2 py-1 text-center text-foreground"
                      />
                    </span>
                  </div>
                  <p className="text-xl font-semibold">
                    {formatCurrency(cartItem.price * cartItem.quantity)}
                  </p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        <Card className="h-fit border border-border/70 lg:sticky lg:top-4">
          <CardHeader>
            <CardTitle>Order summary</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex justify-between">
              <span>Subtotal</span>
              <span className="font-semibold">{formatCurrency(total)}</span>
            </div>
            <div className="flex justify-between">
              <span>Deposit ({depositPercentage}%)</span>
              <span className="font-semibold text-primary">
                {formatCurrency(depositAmount)}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Balance on delivery</span>
              <span>{formatCurrency(total - depositAmount)}</span>
            </div>
            <Alert className="mt-4">
              <AlertTitle>Smart supplier selection</AlertTitle>
              <AlertDescription>
                Our system will automatically optimize your order to source
                items from the best available suppliers based on price and
                availability.
              </AlertDescription>
            </Alert>
            {error && (
              <Alert variant="destructive">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
          </CardContent>
          <CardFooter className="flex flex-col gap-3">
            <Button
              className="w-full"
              onClick={handleCheckout}
              disabled={items.length === 0}
            >
              Proceed to checkout
            </Button>
            <Button variant="ghost" className="w-full" onClick={clearCart}>
              Clear cart
            </Button>
          </CardFooter>
        </Card>
      </div>
    </div>
  );
}
