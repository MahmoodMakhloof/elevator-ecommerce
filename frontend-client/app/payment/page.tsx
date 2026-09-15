"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { apiClient } from "@/lib/api/client";
import { useAuthStore } from "@/lib/store/auth.store";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Loader2, AlertCircle, CheckCircle2 } from "lucide-react";
import { toast } from "react-hot-toast";
import { useI18n } from "@/lib/i18n";

export default function PaymentPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { t, locale } = useI18n();
  const { user, fetchUser, sessionState } = useAuthStore();

  const orderId = searchParams.get("orderId");
  const [order, setOrder] = useState<any>(null);
  const [iframeUrl, setIframeUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [paid, setPaid] = useState(false);

  useEffect(() => {
    if (user) return;
    if (sessionState === "anonymous") router.push("/login?redirect=/payment");
    else if (sessionState !== "authenticated") void fetchUser();
  }, [user, router, fetchUser, sessionState]);

  useEffect(() => {
    if (!orderId || !user) return;

    const init = async () => {
      try {
        const orderData = await apiClient.getOrder(orderId);
        setOrder(orderData);

        if (orderData.paymentStatus === "PAID") {
          setPaid(true);
          setLoading(false);
          return;
        }

        const billing = orderData.shippingAddress || {};
        const payment = await apiClient.createPaymobPayment({
          orderId,
          firstName: billing.firstName || user.name?.split(" ")[0] || "Customer",
          lastName:
            billing.lastName || user.name?.split(" ").slice(1).join(" ") || "",
          email: billing.email || user.email,
          phone: billing.phone || user.phone,
          address: billing.street || billing.address || "NA",
          city: billing.city || "Cairo",
          governorate: billing.governorate,
          apartment: billing.apartment,
          floor: billing.floor,
          building: billing.building,
          postalCode: billing.postalCode,
        });

        // Only ever embed the real Paymob checkout — a compromised or buggy
        // backend response must not be able to point the payment frame at an
        // arbitrary (phishing) URL.
        let iframeOrigin = "";
        try {
          iframeOrigin = new URL(payment.iframeUrl).origin;
        } catch {
          // fall through to the rejection below
        }
        if (iframeOrigin !== "https://accept.paymob.com") {
          throw new Error(`Refusing non-Paymob payment URL (${iframeOrigin || "invalid URL"})`);
        }
        setIframeUrl(payment.iframeUrl);
      } catch (err: any) {
        setError(
          err?.response?.data?.message ||
            (locale === "ar"
              ? "تعذّر تحميل بوابة الدفع"
              : "Could not load payment gateway")
        );
      } finally {
        setLoading(false);
      }
    };

    init();
  }, [orderId, user, locale]);

  // Poll order status while the iframe is shown.
  useEffect(() => {
    if (!orderId || paid || !iframeUrl) return;

    const interval = setInterval(async () => {
      try {
        const orderData = await apiClient.getOrder(orderId);
        if (orderData.paymentStatus === "PAID") {
          setPaid(true);
          clearInterval(interval);
          toast.success(
            locale === "ar" ? "تم الدفع بنجاح" : "Payment successful"
          );
          router.push("/orders");
        }
      } catch {
        // ignore polling errors
      }
    }, 5000);

    return () => clearInterval(interval);
  }, [orderId, paid, iframeUrl, locale, router]);

  if (!orderId) {
    return (
      <div className="container px-4 py-16 text-center sm:px-6 lg:px-8">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-destructive-soft">
          <AlertCircle className="h-8 w-8 text-destructive" />
        </div>
        <h1 className="mt-4 text-xl font-semibold">
          {locale === "ar" ? "رقم الطلب مفقود" : "Order ID missing"}
        </h1>
        <Button className="mt-6" onClick={() => router.push("/cart")}>
          {locale === "ar" ? "العودة إلى سلة التسوق" : "Back to cart"}
        </Button>
      </div>
    );
  }

  return (
    <div className="container px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
      <div className="border-b border-border pb-6">
        <h1 className="text-3xl font-bold tracking-tight text-foreground md:text-4xl">
          {locale === "ar" ? "إتمام الدفع" : "Complete payment"}
        </h1>
        <p className="mt-2 max-w-2xl text-base leading-relaxed text-muted-foreground">
          {locale === "ar"
            ? "أكمل الدفع بأمان عبر بوابة Paymob."
            : "Complete your payment securely via Paymob."}
        </p>
      </div>

      <Card className="mt-6 overflow-hidden">
        <CardContent className="p-0">
          {loading && (
            <div className="relative aspect-[4/3] w-full md:aspect-[16/9]">
              <Skeleton className="absolute inset-0 h-full w-full rounded-none" />
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3">
                <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                <p className="text-sm text-muted-foreground">
                  {locale === "ar" ? "جارٍ تهيئة الدفع…" : "Preparing payment…"}
                </p>
              </div>
            </div>
          )}

          {error && !loading && (
            <div className="flex flex-col items-center justify-center py-16 px-6 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-destructive-soft">
                <AlertCircle className="h-8 w-8 text-destructive" />
              </div>
              <p className="mt-4 font-medium text-destructive">{error}</p>
              <Button className="mt-6" onClick={() => router.push("/orders")}>
                {locale === "ar" ? "العودة إلى الطلبات" : "Back to orders"}
              </Button>
            </div>
          )}

          {paid && (
            <div className="flex flex-col items-center justify-center py-16 px-6 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-success-soft">
                <CheckCircle2 className="h-8 w-8 text-success" />
              </div>
              <p className="mt-4 text-lg font-semibold">
                {locale === "ar" ? "تم الدفع بنجاح" : "Payment successful"}
              </p>
              <Button className="mt-6" onClick={() => router.push("/orders")}>
                {locale === "ar" ? "عرض الطلبات" : "View orders"}
              </Button>
            </div>
          )}

          {iframeUrl && !loading && !paid && !error && (
            <div className="relative aspect-[4/3] w-full md:aspect-[16/9]">
              <iframe
                src={iframeUrl}
                title="Paymob payment"
                className="absolute inset-0 h-full w-full border-0"
                allow="payment"
                sandbox="allow-scripts allow-forms allow-same-origin allow-top-navigation allow-popups"
              />
            </div>
          )}
        </CardContent>
      </Card>

      {!loading && !error && !paid && (
        <div className="mt-6 flex justify-center gap-4">
          <Button variant="outline" onClick={() => router.push("/orders")}>
            {locale === "ar" ? "العودة لاحقًا" : "Pay later"}
          </Button>
        </div>
      )}
    </div>
  );
}
