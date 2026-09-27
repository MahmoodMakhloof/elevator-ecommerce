import type { Metadata } from "next";
import StudioClient from "./StudioClient";

export const metadata: Metadata = {
  title: "Montra Cabin Studio — صمّم كابينة المصعد",
  description:
    "Design passenger, hospital, freight and home elevator cabins in 3D. Export CAD drawings and spec sheets, then order from Montra.",
  alternates: { canonical: "/studio" },
};

export default function Page() {
  return <StudioClient />;
}
