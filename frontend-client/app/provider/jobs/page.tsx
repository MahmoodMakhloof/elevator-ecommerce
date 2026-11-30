import { redirect } from "next/navigation";

/** Notification links point at /provider/jobs/<id>; the list itself lives on /provider. */
export default function ProviderJobsIndex() {
  redirect("/provider");
}
