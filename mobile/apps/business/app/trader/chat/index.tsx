/** «المحادثات» — the trader's managed-market conversations with customers (anonymous «العميل»). */
import { router, Stack } from 'expo-router';
import { ChatInbox, useI18n } from '@montra/core';

export default function TraderChatInboxScreen() {
  const { t } = useI18n();
  return (
    <>
      <Stack.Screen options={{ title: t('common.chat.title') }} />
      <ChatInbox side="trader" onOpen={(id) => router.push({ pathname: '/trader/chat/[id]', params: { id } })} />
    </>
  );
}
