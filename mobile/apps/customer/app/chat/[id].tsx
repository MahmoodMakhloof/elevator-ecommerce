/** One conversation with an anonymous trader («تاجر #N»): live over the socket, polling when it is down. */
import { Stack, useLocalSearchParams } from 'expo-router';
import { ChatRoom, useI18n, useSession } from '@montra/core';
import { SignInPrompt } from '../../src/components/SignInPrompt';

export default function ChatRoomScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useI18n();
  const signedIn = useSession((s) => s.status === 'signedIn');
  return (
    <>
      <Stack.Screen options={{ title: t('common.chat.room') }} />
      {signedIn && id ? <ChatRoom threadId={String(id)} mine="CUSTOMER" /> : <SignInPrompt context="chat" />}
    </>
  );
}
