/** Admin building blocks. Import from "@/components/admin". Rules: ADMIN_DESIGN_SYSTEM.md. */
export { PageHeader, type PageHeaderProps } from "./page-header";
export { Section, type SectionProps } from "./section";
export { StatCard, type StatCardProps } from "./stat-card";
export { EmptyState, type EmptyStateProps } from "./empty-state";
export { ErrorState, type ErrorStateProps } from "./error-state";
export { LoadingState, type LoadingStateProps, type LoadingVariant } from "./loading-state";
export { StatusBadge, type StatusBadgeProps } from "./status-badge";
export { Money, type MoneyProps } from "./money";
export { DateText, type DateTextProps } from "./date-text";
export { FilterTabs, SegmentedControl, type FilterTabsProps, type FilterOption } from "./filter-tabs";
export { SearchInput, type SearchInputProps } from "./search-input";
export { ResponsiveTable, type ResponsiveTableProps, type ResponsiveColumn } from "./responsive-table";
export { Pagination, type PaginationProps } from "./pagination";
export { ConfirmDialog, useConfirm, type ConfirmDialogProps, type ConfirmOptions, type ConfirmResult } from "./confirm-dialog";
export { usePrompt, type PromptOptions } from "./prompt-dialog";
export { InfoRow, InfoList, type InfoRowProps } from "./info-row";
export { TONE_SOFT_CLASSES, TONE_TEXT_CLASSES, getStatusTone, type Tone } from "@/lib/status/status-tones";
