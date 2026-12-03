import type { ReactNode } from 'react';
import { ApiError } from '../api/http';
import { EmptyState, type EmptyStateProps } from './EmptyState';
import { ErrorState } from './ErrorState';
import { NoPermission, type NoPermissionProps } from './NoPermission';
import { DetailSkeleton, ListSkeleton } from './Skeleton';

export interface ScreenStateProps {
  loading?: boolean;
  error?: unknown;
  onRetry?: () => void;
  /** True when loaded and there is nothing to show; renders `empty`. */
  isEmpty?: boolean;
  /** The required next step lives in `empty.action`. */
  empty?: EmptyStateProps;
  /** Shape of the loading placeholder. */
  skeleton?: 'list' | 'detail' | ReactNode;
  rows?: number;
  /** Treat a 401 as «guest: sign in» instead of a generic error. */
  guest?: boolean;
  noPermission?: Omit<NoPermissionProps, 'guest'>;
  children: ReactNode;
}

/**
 * One wrapper for the five screen states: loading skeleton, error with retry,
 * offline (ErrorState switches wording/icon on network errors), no permission
 * (403), empty with next step; otherwise the children.
 */
export function ScreenState({
  loading,
  error,
  onRetry,
  isEmpty,
  empty,
  skeleton = 'list',
  rows,
  guest,
  noPermission,
  children,
}: ScreenStateProps) {
  if (loading) {
    if (skeleton === 'list') return <ListSkeleton rows={rows} />;
    if (skeleton === 'detail') return <DetailSkeleton blocks={rows} />;
    return <>{skeleton}</>;
  }
  if (error) {
    if (error instanceof ApiError && error.status === 403) return <NoPermission {...noPermission} />;
    if (error instanceof ApiError && error.status === 401 && guest) return <NoPermission guest {...noPermission} />;
    return <ErrorState error={error} onRetry={onRetry} />;
  }
  if (isEmpty) return <EmptyState {...empty} />;
  return <>{children}</>;
}
