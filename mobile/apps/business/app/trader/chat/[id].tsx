/** One conversation with an anonymous customer, from a managed request the trader offered on. */
import { Stack, useLocalSearchParams } from 'expo-router';
import { ChatRoom, useI18n } from '@montra/core';

export default function TraderChatRoomScreen() {
  const { t } = useI18n();
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <>
      <Stack.Screen options={{ title: t('common.chat.room') }} />
      {id ? <ChatRoom threadId={String(id)} mine="TRADER" /> : null}
    </>
  );
}
