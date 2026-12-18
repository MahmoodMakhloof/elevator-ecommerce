/** «محادثاتي» — the customer's managed-market conversations with anonymous traders. */
import { router, Stack } from 'expo-router';
import { ChatInbox, useI18n, useSession } from '@montra/core';
import { SignInPrompt } from '../../src/components/SignInPrompt';

export default function ChatInboxScreen() {
  const { t } = useI18n();
  const signedIn = useSession((s) => s.status === 'signedIn');
  return (
    <>
      <Stack.Screen options={{ title: t('common.chat.mine') }} />
      {signedIn ? <ChatInbox side="customer" onOpen={(id) => router.push({ pathname: '/chat/[id]', params: { id } })} /> : <SignInPrompt context="chat" />}
    </>
  );
}
