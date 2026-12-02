import type { ReactNode } from "react";
import { ProviderNav } from "./_nav";

/** OWNER: agent "PROVIDERS". Shared shell of /provider/* (dashboard, profile, reviews, subscription, tenders). */
export default function ProviderLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <ProviderNav />
      {children}
    </>
  );
}
