import { permanentRedirect } from "next/navigation";

/** The old cabin designer's landing page: the Cabin Studio replaced it. */
export default function DesignCabinPage() {
  permanentRedirect("/studio"); // 308: the old URL is gone for good
}
