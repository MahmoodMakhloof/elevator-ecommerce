import { permanentRedirect } from "next/navigation";

/** The old configurator step: the Cabin Studio replaced it. */
export default function ConfigureCabinPage() {
  permanentRedirect("/studio"); // 308: the old URL is gone for good
}
