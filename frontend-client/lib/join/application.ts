/**
 * Partner application ("انضم لمونترا") — form schema and request payload,
 * matching POST /partner-applications. The backend validates the same rules;
 * this keeps the form from sending something it would reject.
 */

import { z } from "zod";
import { isEgyptianMobile, normalizeEgyptianPhone } from "./digits";

export type PartnerKind = "SUPPLIER" | "CABIN_FACTORY";

export interface PartnerApplicationInput {
  kind: PartnerKind;
  companyName: string;
  contactName: string;
  /** Normalised Egyptian mobile, e.g. 01012345678. */
  phone: string;
  email?: string;
  governorate: string;
  /** Geo region (GET /geo/countries/EG/regions) the governorate names, when picked from the list. */
  regionId?: string;
  city?: string;
  commercialRecord?: string;
  specialties?: string;
  message?: string;
  /** Honeypot — left empty by humans, sent as-is. */
  website?: string;
}

export interface PartnerApplicationResult {
  ok: true;
  reference: string;
  /** A supplier who proved the phone gets an (unverified) account at once: «حسابك جاهز». */
  autoApproved?: boolean;
}

/**
 * Error messages are codes the page maps to Arabic/English text, so the
 * schema itself stays language-free (and testable).
 */
const optionalText = (max: number) => z.string().trim().max(max, "tooLong");

export const partnerApplicationSchema = z.object({
  kind: z.enum(["SUPPLIER", "CABIN_FACTORY"]),
  companyName: z.string().trim().min(2, "required").max(150, "tooLong"),
  contactName: z.string().trim().min(2, "required").max(100, "tooLong"),
  phone: z.string().trim().min(1, "required").refine(isEgyptianMobile, "phone"),
  email: z
    .string()
    .trim()
    .max(191, "tooLong")
    .refine((v) => v === "" || z.string().email().safeParse(v).success, "email"),
  governorate: z.string().trim().min(2, "required").max(60, "tooLong"),
  city: optionalText(80),
  commercialRecord: optionalText(50),
  specialties: optionalText(500),
  message: optionalText(1000),
  website: z.string(),
});

export type PartnerApplicationForm = z.input<typeof partnerApplicationSchema>;

export const EMPTY_APPLICATION: PartnerApplicationForm = {
  kind: "SUPPLIER",
  companyName: "",
  contactName: "",
  phone: "",
  email: "",
  governorate: "",
  city: "",
  commercialRecord: "",
  specialties: "",
  message: "",
  website: "",
};

const orUndefined = (v: string | undefined) => {
  const s = (v ?? "").trim();
  return s === "" ? undefined : s;
};

/** Form values → request body: trimmed, phone normalised, empty optionals omitted. */
export function toPartnerApplicationPayload(form: PartnerApplicationForm): PartnerApplicationInput {
  return {
    kind: form.kind,
    companyName: form.companyName.trim(),
    contactName: form.contactName.trim(),
    phone: normalizeEgyptianPhone(form.phone),
    email: orUndefined(form.email),
    governorate: form.governorate.trim(),
    city: orUndefined(form.city),
    commercialRecord: orUndefined(form.commercialRecord),
    specialties: orUndefined(form.specialties),
    message: orUndefined(form.message),
    website: form.website,
  };
}

/** The API's 400 body is `{ message: string[] | string }`. */
export function serverMessage(data: unknown): string | null {
  const m = (data as { message?: unknown } | null | undefined)?.message;
  if (Array.isArray(m)) {
    const parts = m.filter((x): x is string => typeof x === "string" && x.trim() !== "");
    return parts.length ? parts.join(" · ") : null;
  }
  return typeof m === "string" && m.trim() !== "" ? m : null;
}
