"use client";

import { useSearchParams } from "next/navigation";

export default function PaymentFailedPage() {
  const search = useSearchParams();
  const payment = search.get("payment");

  return (
    <div className="max-w-xl mx-auto p-6 text-right">
      <h1 className="text-2xl font-bold text-red-700 mb-2">فشل الدفع ❌</h1>
      <p className="text-gray-700">رقم عملية الدفع: {payment || "غير متوفر"}</p>
      <p className="text-gray-600 mt-4">
        برجاء إعادة المحاولة أو استخدام طريقة دفع أخرى.
      </p>
    </div>
  );
}
