"use client";

import { RoleGate } from "@/components/RoleGate";
import { TrustCard } from "@/components/trust/TrustCard";

/** Trust profile: what customers and other users see about this account (ratings, verifications, confirmed deals, upheld reports). */
export default function Page() {
  return (
    <RoleGate allow={["TRADER", "CABIN_MANUFACTURER"]}>
      <div className="mx-auto max-w-3xl space-y-3 p-4">
        <TrustCard target={{ by: "me" }} showError />
      </div>
    </RoleGate>
  );
}
