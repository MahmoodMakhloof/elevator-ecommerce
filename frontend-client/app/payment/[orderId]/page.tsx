"use client";

import React, { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";

export default function PayOrderPage({
  params,
}: {
  params: { orderId: string };
}) {
  const { orderId } = params;
  const [iframeUrl, setIframeUrl] = useState<string>("");
  const [error, setError] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(true);

  const search = useSearchParams();

  useEffect(() => {
    async function createPayment() {
      try {
        const apiBase =
          process.env.NEXT_PUBLIC_API_URL || "http://localhost:4422/api/v1";
        const token =
          typeof window !== "undefined" ? localStorage.getItem("token") : null;

        if (!token) {
          setError("برجاء تسجيل الدخول أولاً");
          setLoading(false);
          return;
        }

        const billingData = {
          firstName: search.get("firstName") || "",
          lastName: search.get("lastName") || "",
          email: search.get("email") || "",
          phone: search.get("phone") || "",
          address: search.get("address") || "",
          city: search.get("city") || "Cairo",
        };

        const res = await fetch(`${apiBase}/payments/create`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ orderId, billingData }),
        });

        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.message || "فشل إنشاء الدفع");
        }

        const url = data?.iframeUrl || data?.payment?.iframeUrl || "";
        
        // In dev mode, iframeUrl points to simulation page - redirect directly
        if (url.includes("/dev/simulate-payment")) {
          window.location.href = url;
          return;
        }

        setIframeUrl(url);
        setLoading(false);
      } catch (e: any) {
        setError(e.message || "حدث خطأ غير متوقع");
        setLoading(false);
      }
    }

    createPayment();
  }, [orderId]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-[70vh]">
        <p className="text-gray-600">جاري تجهيز صفحة الدفع...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="max-w-xl mx-auto p-6">
        <h1 className="text-xl font-semibold mb-3">خطأ في الدفع</h1>
        <p className="text-red-600">{error}</p>
      </div>
    );
  }

  if (!iframeUrl) {
    return (
      <div className="max-w-xl mx-auto p-6">
        <h1 className="text-xl font-semibold mb-3">
          لم يتم العثور على رابط الدفع
        </h1>
        <p className="text-gray-600">برجاء المحاولة مرة أخرى.</p>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto p-4">
      <h1 className="text-2xl font-bold mb-4 text-right">
        إتمام الدفع للطلب #{orderId}
      </h1>
      <div className="w-full aspect-[4/5] border rounded overflow-hidden">
        <iframe
          src={iframeUrl}
          className="w-full h-full"
          title="Paymob Payment"
          allow="payment *;"
        />
      </div>
      <p className="text-sm text-gray-500 mt-3 text-right">
        سيتم تحويلك تلقائياً بعد إتمام عملية الدفع.
      </p>
    </div>
  );
}
