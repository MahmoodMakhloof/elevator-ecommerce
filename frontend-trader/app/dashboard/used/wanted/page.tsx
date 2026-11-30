"use client";

import { RoleGate } from "@/components/RoleGate";
import { UsedWantedList } from "@/components/used/UsedWanted";

/** USED-MARKET — سوق المستعمل in the trader portal (traders and factories). */
export default function Page() {
  return (
    <RoleGate allow={["TRADER", "CABIN_MANUFACTURER"]}>
      <UsedWantedList />
    </RoleGate>
  );
}
