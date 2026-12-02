"use client";

import { RoleGate } from "@/components/RoleGate";
import { UsedFavorites } from "@/components/used/UsedLists";

/** USED-MARKET — سوق المستعمل in the trader portal (traders and factories). */
export default function Page() {
  return (
    <RoleGate allow={["TRADER", "CABIN_MANUFACTURER"]}>
      <UsedFavorites />
    </RoleGate>
  );
}
