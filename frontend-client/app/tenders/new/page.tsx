import type { Metadata } from "next";
import { Suspense } from "react";
import { NewTenderClient } from "./NewTenderClient";

export const metadata: Metadata = {
  title: "مناقصة جديدة — مونترا",
  robots: { index: false, follow: false },
};

/** `?fromProject=<id>` / `?fromDraft=<token>`: pre-filled from the BOM tool (docs/BOM_TOOL.md). */
export default function NewTenderPage() {
  return (
    <Suspense fallback={null}>
      <NewTenderClient />
    </Suspense>
  );
}
