/**
 * Semantic tones shared by StatusBadge, StatCard and friends. Maps 1:1 to
 * Badge variants and to the soft token pairs in globals.css.
 *
 * Status colour rules (MONTRA_DESIGN_SYSTEM.md):
 *   success -> paid, delivered, completed, approved, live
 *   warning -> needs the supplier's action / pending / awaiting
 *   info    -> in progress, informational (shipped, under review)
 *   danger  -> failed, rejected, overdue
 *   neutral -> cancelled, closed, archived, inactive
 *   primary -> brand highlight (rare)
 */
export type Tone = "neutral" | "primary" | "success" | "warning" | "danger" | "info";

export const TONE_SOFT_CLASSES: Record<Tone, string> = {
  neutral: "bg-muted text-muted-foreground",
  primary: "bg-accent text-accent-foreground",
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning",
  danger: "bg-destructive-soft text-destructive",
  info: "bg-info-soft text-info",
};

export const TONE_TEXT_CLASSES: Record<Tone, string> = {
  neutral: "text-foreground",
  primary: "text-primary",
  success: "text-success",
  warning: "text-warning",
  danger: "text-destructive",
  info: "text-info",
};
