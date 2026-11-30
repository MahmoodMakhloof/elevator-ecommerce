"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { RoleGate } from "@/components/RoleGate";
import { UsedListingForm } from "@/components/used/UsedListingForm";

function Form() {
  const id = useSearchParams().get("id");
  return <UsedListingForm editId={id} />;
}

/** USED-MARKET — post or edit (?id=) a listing in the trader portal. */
export default function Page() {
  return (
    <RoleGate allow={["TRADER", "CABIN_MANUFACTURER"]}>
      <Suspense>
        <Form />
      </Suspense>
    </RoleGate>
  );
}
