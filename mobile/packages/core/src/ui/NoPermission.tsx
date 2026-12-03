import { EmptyState, type EmptyStateProps } from './EmptyState';
import { useI18n } from '../i18n/I18nProvider';

export interface NoPermissionProps {
  /** Guest (not signed in) gets an invitation to sign in; a wrong role gets an explanation. */
  guest?: boolean;
  title?: string;
  message?: string;
  action?: EmptyStateProps['action'];
}

/** «Not for you» screen: says why, and offers the next step. */
export function NoPermission({ guest = false, title, message, action }: NoPermissionProps) {
  const { t } = useI18n();
  return (
    <EmptyState
      icon="lock-closed-outline"
      title={title ?? t(guest ? 'common.states.guestTitle' : 'common.states.noPermissionTitle')}
      message={message ?? t(guest ? 'common.states.guestBody' : 'common.states.noPermissionBody')}
      action={action}
    />
  );
}
