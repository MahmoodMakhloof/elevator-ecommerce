import { redirect } from "next/navigation";

/** Legacy route — supplier orders now live at /dashboard/orders. */
export default function LegacySubOrdersPage() {
  redirect("/dashboard/orders");
}
