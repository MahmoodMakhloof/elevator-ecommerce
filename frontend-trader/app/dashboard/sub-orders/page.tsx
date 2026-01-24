"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function SubOrdersPage() {
  const router = useRouter();

  useEffect(() => {
    // Redirect to the accepted supplier orders page
    // This maintains backward compatibility while using the new URL structure
    router.replace("/dashboard/supplier-orders/accepted");
  }, [router]);

  return (
    <div className="flex items-center justify-center min-h-screen">
      <div className="text-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto"></div>
        <p className="mt-4 text-muted-foreground">Loading...</p>
      </div>
    </div>
  );
}
