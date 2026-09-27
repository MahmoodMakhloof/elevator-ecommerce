import { redirect } from "next/navigation";

/** The old configurator step: the Cabin Studio replaced it. */
export default function ConfigureCabinPage() {
  redirect("/studio");
}
