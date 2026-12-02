"use client";

import { useParams } from "next/navigation";
import { RoleGate } from "@/components/RoleGate";
import { UsedSeller } from "@/components/used/UsedLists";

/** USED-MARKET — سوق المستعمل in the trader portal. */
export default function Page() {
  const { id } = useParams<{ id: string }>();
  return (
    <RoleGate allow={["TRADER", "CABIN_MANUFACTURER"]}>
      <UsedSeller userId={id} />
    </RoleGate>
  );
}
