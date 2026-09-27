"use client";

import { Suspense, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { StudioShell } from "@/components/studio/StudioShell";
import { useStudioUiStore } from "@/lib/store/studioUi.store";

/** `?mode=pro` opens the studio in Pro. Read once; the mode is the user's to change after that. */
function ModeFromQuery() {
  const params = useSearchParams();
  const wantsPro = params.get("mode") === "pro";
  useEffect(() => {
    if (wantsPro) useStudioUiStore.getState().setMode("pro");
    // Once, on arrival only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}

export default function StudioClient() {
  return (
    <>
      {/* Only the query reader suspends, so the shell itself still prerenders. */}
      <Suspense fallback={null}>
        <ModeFromQuery />
      </Suspense>
      <StudioShell />
    </>
  );
}
