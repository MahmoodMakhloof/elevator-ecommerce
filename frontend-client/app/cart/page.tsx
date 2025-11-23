"use client";

import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useCartStore } from "@/lib/store/cart.store";
import { useAuthStore } from "@/lib/store/auth.store";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { formatCurrency } from "@/lib/utils";
import { Trash2, ShoppingBag, Store } from "lucide-react";

export default function CartPage() {
  const router = useRouter();
  const {
    items,
    removeItem,
    updateQuantity,
    clearCart,
    getTotal,
    validateSingleTrader,
    error
  } = useCartStore();
  const { user } = useAuthStore();

  const total = getTotal();
  const depositAmount = total * 0.3;

  const handleCheckout = () => {
    if (!validateSingleTrader()) return;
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
            Explore products from certified suppliers and add them here.
          </p>
          <Button className="mt-6" asChild>
            <Link href="/products">Browse catalog</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[2fr,1fr]">
      <div className="space-y-4">
        {items.map((item) => (
          <Card key={item.product.id} className="border border-border/70">
            <CardContent className="flex flex-col gap-4 p-4 sm:flex-row">
              <div className="relative h-32 w-full overflow-hidden rounded-2xl bg-muted sm:w-40">
                <Image
                  src={item.product.images?.[0]?.url || "/placeholder-product.svg"}
                  alt={item.product.name}
                  fill
                  className="object-cover"
                />
              </div>
              <div className="flex flex-1 flex-col gap-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="text-lg font-semibold">{item.product.name}</h3>
                    <p className="text-sm text-muted-foreground">
                      {item.product.description?.slice(0, 90)}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => removeItem(item.product.id)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
                  <Badge variant="outline" className="gap-1">
                    <Store className="h-3 w-3" /> {item.product.trader?.companyName}
                  </Badge>
                  <span>
                    Qty:
                    <input
                      type="number"
                      min={1}
                      value={item.quantity}
                      onChange={(e) =>
                        updateQuantity(item.product.id, Number(e.target.value))
                      }
                      className="ml-2 w-16 rounded-xl border border-border bg-transparent px-2 py-1 text-center text-foreground"
                    />
                  </span>
                </div>
                <p className="text-xl font-semibold">
                  {formatCurrency(item.product.price * item.quantity)}
                </p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card className="h-fit border border-border/70">
        <CardHeader>
          <CardTitle>Order summary</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <div className="flex justify-between">
            <span>Subtotal</span>
            <span className="font-semibold">{formatCurrency(total)}</span>
          </div>
          <div className="flex justify-between">
            <span>Deposit (30%)</span>
            <span className="font-semibold text-primary">
              {formatCurrency(depositAmount)}
            </span>
          </div>
          <div className="flex justify-between">
            <span>Balance on delivery</span>
            <span>{formatCurrency(total - depositAmount)}</span>
          </div>
          <Alert className="mt-4">
            <AlertTitle>Single supplier policy</AlertTitle>
            <AlertDescription>
              Each order must contain items from a single supplier to ensure consolidated
              shipping. Complete or clear your current cart to switch suppliers.
            </AlertDescription>
          </Alert>
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
        </CardContent>
        <CardFooter className="flex flex-col gap-3">
          <Button className="w-full" onClick={handleCheckout} disabled={!validateSingleTrader()}>
            Proceed to checkout
          </Button>
          <Button variant="ghost" className="w-full" onClick={clearCart}>
            Clear cart
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}

