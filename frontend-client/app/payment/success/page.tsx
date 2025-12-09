"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";

function PaymentSuccessContent() {
  const search = useSearchParams();
  const payment = search.get("payment");

  return (
    <div className="max-w-xl mx-auto p-6 text-right">
      <h1 className="text-2xl font-bold text-green-700 mb-2">
        تم الدفع بنجاح ✅
      </h1>
      <p className="text-gray-700">رقم عملية الدفع: {payment || "غير متوفر"}</p>
      <p className="text-gray-600 mt-4">شكراً لتعاملك معنا.</p>
    </div>
  );
}

export default function PaymentSuccessPage() {
  return (
    <Suspense fallback={<div>Loading...</div>}>
      <PaymentSuccessContent />
    </Suspense>
  );
}
