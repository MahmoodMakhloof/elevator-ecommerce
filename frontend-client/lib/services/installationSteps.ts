import { ClipboardList, Inbox, Scale, MessageCircle } from "lucide-react";
import type { ServiceStep } from "@/components/services/ServiceSteps";

/**
 * How the open market for elevator work runs (owner decision, 2026-12-06):
 * describe the elevator → verified companies and technicians send offers,
 * each with its own inspection fee and price → compare → contact directly.
 * Montra does not do the work and takes no money.
 *
 * Shared by the home sections and the service pages so the copy cannot
 * drift. `L` is the caller's `(ar, en) => string` locale picker. The bodies
 * stay short: the home page shows them under each step.
 */
export function getOfferSteps(
  L: (ar: string, en: string) => string,
  kind: "installation" | "maintenance" = "installation",
  managed = false,
): ServiceStep[] {
  return [
    {
      icon: ClipboardList,
      title: kind === "installation" ? L("صف المبنى والمصعد", "Describe the building") : L("صف المصعد والمشكلة", "Describe the elevator"),
      body:
        kind === "installation"
          ? L("نوع المبنى وعدد الأدوار، وصور البئر إن وُجدت.", "Building type and floors, with photos of the shaft if you have them.")
          : L("نوع المصعد وما يحدث له، بصورة أو رسالة صوتية.", "The elevator type and what is wrong, with a photo or a voice note."),
    },
    {
      icon: Inbox,
      title: L("تصلك العروض", "Offers arrive"),
      body: L(
        "شركات وفنيون موثّقون، يذكر كلٌّ منهم رسوم المعاينة وسعره.",
        "Verified companies and technicians, each stating its inspection fee and price.",
      ),
    },
    {
      icon: Scale,
      title: L("قارن بينها", "Compare them"),
      body: L("السعر والتقييمات والمسافة منك في مكان واحد.", "Price, ratings and distance, side by side."),
    },
    {
      icon: MessageCircle,
      title: managed ? L("تتابع مونترا معك", "Montra follows up") : L("تواصل مباشرة", "Contact directly"),
      body: managed
        ? L(
            "تختار مونترا لك الأنسب وتتابع الموعد والتنفيذ معك.",
            "Montra picks the best fit and follows the visit and the work with you.",
          )
        : L(
            "تتفق مع من تختاره على الموعد والتنفيذ، دون وسيط.",
            "Agree the visit and the work with the one you choose, with no middleman.",
          ),
    },
  ];
}

/** The installation form of the steps (kept for the existing imports). */
export function getInstallationSteps(L: (ar: string, en: string) => string, managed = false): ServiceStep[] {
  return getOfferSteps(L, "installation", managed);
}
