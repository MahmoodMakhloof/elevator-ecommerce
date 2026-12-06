"use client";

import { RoleGate } from "@/components/RoleGate";
import { UsedBrowse } from "@/components/used/UsedBrowse";
import { Suspense } from "react";

/** USED-MARKET — سوق المستعمل in the trader portal (traders and factories). */
export default function Page() {
  return (
    <RoleGate allow={["TRADER", "CABIN_MANUFACTURER"]}>
      <Suspense>
        <UsedBrowse />
      </Suspense>
    </RoleGate>
  );
}
