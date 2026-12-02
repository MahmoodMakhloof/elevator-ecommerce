"use client";

/** OWNER: agent "COMPLETE-SERVICES". «عقود الصيانة»: one contract (provider side: log visits, renew, cancel). */
import { ContractDetail } from "../../../technicians/_ui/contract";

export function ProviderContractClient() {
  return <ContractDetail role="provider" />;
}
