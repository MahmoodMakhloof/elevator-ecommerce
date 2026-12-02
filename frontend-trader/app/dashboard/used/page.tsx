"use client";

import { RoleGate } from "@/components/RoleGate";
import { UsedBrowse } from "@/components/used/UsedBrowse";

/** USED-MARKET — سوق المستعمل in the trader portal (traders and factories). */
export default function Page() {
  return (
    <RoleGate allow={["TRADER", "CABIN_MANUFACTURER"]}>
      <UsedBrowse />
    </RoleGate>
  );
}
