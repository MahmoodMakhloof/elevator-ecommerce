"use client";

import { useParams } from "next/navigation";
import { RoleGate } from "@/components/RoleGate";
import { UsedWantedDetail } from "@/components/used/UsedWanted";

/** USED-MARKET — سوق المستعمل in the trader portal. */
export default function Page() {
  const { id } = useParams<{ id: string }>();
  return (
    <RoleGate allow={["TRADER", "CABIN_MANUFACTURER"]}>
      <UsedWantedDetail id={id} />
    </RoleGate>
  );
}
