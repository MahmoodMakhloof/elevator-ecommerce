import { redirect } from "next/navigation";

/** The old cabin designer's landing page: the Cabin Studio replaced it. */
export default function DesignCabinPage() {
  redirect("/studio");
}
