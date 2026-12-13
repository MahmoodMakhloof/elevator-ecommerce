/** «المحادثات»: my managed-market conversations, newest first, with unread badges (customer and business apps). */
import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { useI18n } from '../i18n/I18nProvider';
import { usePolling } from '../hooks/usePolling';
import { EmptyState } from '../ui/EmptyState';
import { ListItem } from '../ui/ListItem';
import { Loading } from '../ui/Loading';
import { Screen } from '../ui/Screen';
import { Text } from '../ui/Text';
import { useTheme } from '../ui/theme';
import { chatThreads, type ChatThreadRow } from './api';

export function ChatInbox({ side, onOpen }: { side: 'customer' | 'trader'; onOpen: (threadId: string) => void }) {
  const theme = useTheme();
  const { t } = useI18n();
  const [items, setItems] = useState<ChatThreadRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(async () => {
    try {
      const r = await chatThreads(side);
      setItems(r.items);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [side]);
  useEffect(() => {
    void load();
  }, [load]);
  usePolling(load, 20_000);

  if (failed && !items) {
    return (
      <Screen>
        <Text tone="danger" center>
          {t('common.chat.inboxFailed')}
        </Text>
      </Screen>
    );
  }
  if (!items) return <Loading />;
  if (items.length === 0) {
    return (
      <Screen>
        <EmptyState icon="chatbubbles-outline" title={t('common.chat.inboxEmpty')} message={side === 'customer' ? t('common.chat.inboxEmptyCustomer') : t('common.chat.inboxEmptyTrader')} />
      </Screen>
    );
  }
  return (
    <Screen scroll>
      <View style={{ gap: theme.spacing.sm }}>
        {items.map((th) => (
          <ListItem
            key={th.id}
            title={side === 'customer' ? `${th.counterpart} · ${th.requestTitle}` : th.requestTitle}
            subtitle={th.lastMessagePreview ?? t('common.chat.startChat')}
            leading="chatbubble-ellipses-outline"
            trailing={
              th.unread > 0 ? (
                <View style={{ minWidth: 24, height: 24, borderRadius: 12, paddingHorizontal: 8, backgroundColor: theme.colors.action, alignItems: 'center', justifyContent: 'center' }}>
                  <Text variant="small" style={{ color: theme.colors.onAction }}>
                    {th.unread}
                  </Text>
                </View>
              ) : undefined
            }
            onPress={() => onOpen(th.id)}
          />
        ))}
      </View>
    </Screen>
  );
}
