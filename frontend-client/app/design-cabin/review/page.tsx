import { permanentRedirect } from "next/navigation";

/** Legacy cabin-designer review step: the Cabin Studio replaced it. */
export default function DesignCabinReviewPage() {
  permanentRedirect("/studio");
}
