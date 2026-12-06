/**
 * Portal building blocks. Import from "@/components/portal".
 * APIs are documented on each component; see also lib/i18n/GLOSSARY.md.
 */
export { PageHeader, type PageHeaderProps } from "./page-header";
export { StatCard, type StatCardProps } from "./stat-card";
export { EmptyState, type EmptyStateProps } from "./empty-state";
export { ErrorState, type ErrorStateProps } from "./error-state";
export { LoadingState, type LoadingStateProps, type LoadingVariant } from "./loading-state";
export {
  StatusBadge,
  getStatusLabel,
  getStatusTone,
  STATUS_TONES,
  type StatusBadgeProps,
  type StatusKind,
} from "./status-badge";
export { Money, type MoneyProps } from "./money";
export { DateText, type DateTextProps } from "./date-text";
export { FilterTabs, SegmentedControl, type FilterTabsProps, type FilterOption } from "./filter-tabs";
export { SearchInput, type SearchInputProps } from "./search-input";
export { ResponsiveTable, DataTable, type ResponsiveTableProps, type ResponsiveColumn } from "./responsive-table";
export {
  ConfirmDialog,
  useConfirm,
  type ConfirmDialogProps,
  type ConfirmOptions,
  type ConfirmResult,
} from "./confirm-dialog";
export { Section, type SectionProps } from "./section";
export { InfoRow, InfoList, type InfoRowProps } from "./info-row";
export { Interpolated } from "./interpolated";
export { TONE_SOFT_CLASSES, TONE_TEXT_CLASSES, type Tone } from "./tone";
