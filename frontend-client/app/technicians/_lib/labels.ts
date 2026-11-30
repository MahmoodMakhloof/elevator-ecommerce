/** OWNER: agent "PROVIDERS". Arabic / English labels for the services pages (MSA). */
import type { CategoryGroup, JobStatus, ProKind, ReportReason } from "./api";

export const GROUP_LABEL: Record<CategoryGroup, [string, string]> = {
  ELEVATOR: ["أعمال المصاعد", "Elevator work"],
  SITE_WORKS: ["أعمال الموقع", "Site works"],
  ENGINEERING: ["هندسة وتصميم", "Engineering and design"],
  LOGISTICS: ["أوناش ونقل", "Cranes and transport"],
};

export const KIND_LABEL: Record<ProKind, [string, string]> = {
  TECHNICIAN: ["فني موثّق", "Verified technician"],
  COMPANY: ["شركة موثّقة", "Verified company"],
};

export const STATUS_LABEL: Record<JobStatus, [string, string]> = {
  OPEN: ["يستقبل عروضًا", "Receiving offers"],
  CLOSED: ["مغلق", "Closed"],
  EXPIRED: ["انتهى", "Expired"],
  CANCELLED: ["ملغى", "Cancelled"],
};

export const REASON_LABEL: Record<ReportReason, [string, string]> = {
  SPAM: ["إزعاج أو محتوى غير متعلق", "Spam or unrelated"],
  MISLEADING: ["معلومات مضللة", "Misleading"],
  ABUSIVE: ["إساءة", "Abusive"],
  FRAUD: ["احتيال", "Fraud"],
  NO_RESPONSE: ["لا يرد أو لم يلتزم", "No response or did not show up"],
  PROHIBITED: ["محتوى ممنوع", "Prohibited content"],
  OTHER: ["سبب آخر", "Other"],
};

export const ELEVATOR_LABEL: Record<string, [string, string]> = {
  PASSENGER: ["ركاب", "Passenger"],
  FREIGHT: ["بضائع", "Freight"],
  HOME: ["منزلي", "Home"],
  HOSPITAL: ["مستشفى", "Hospital"],
  ESCALATOR: ["سلم كهربائي", "Escalator"],
  OTHER: ["أخرى", "Other"],
};
