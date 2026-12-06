"use client";

import { RoleGate } from "@/components/RoleGate";
import { UsedMine } from "@/components/used/UsedLists";
import { Suspense } from "react";

/** USED-MARKET — سوق المستعمل in the trader portal (traders and factories). */
export default function Page() {
  return (
    <RoleGate allow={["TRADER", "CABIN_MANUFACTURER"]}>
      <Suspense>
        <UsedMine />
      </Suspense>
    </RoleGate>
  );
}
