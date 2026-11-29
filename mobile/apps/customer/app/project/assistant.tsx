/**
 * OWNER: agent "customer-projects" — Chat assistant (backend chat module).
 *
 * POST /chat/message (text) and POST /chat/image (part photo + caption), both
 * open to guests (signed-in conversations are stored server-side). Replies may
 * carry suggested parts, shown as cards that open the store item. Memory
 * follows the web widget's protocol (chatMemory.ts) so long chats stay within
 * the 50-turn limit without losing context.
 */

import { useCallback, useRef, useState } from 'react';
import { Stack } from 'expo-router';
import { Alert, FlatList, Pressable, StyleSheet, TextInput, View } from 'react-native';
import {
  Chip,
  Icon,
  Loading,
  Screen,
  Text,
  compressImage,
  pickImages,
  projectsApi,
  takePhoto,
  toast,
  useI18n,
  useTheme,
  type PickResult,
} from '@montra/core';
import { ChatBubble } from '../../src/features/projects/chat/ChatBubble';
import { EMPTY_MEMORY, nextMemory, sendStart, sendableTurns, type ChatMemory, type ChatMessage } from '../../src/features/projects/chat/chatMemory';

const SUGGESTIONS = ['s1', 's2', 's3'] as const;
let seq = 0;
const newId = () => `m${Date.now()}-${seq++}`;

export default function ProjectAssistantScreen() {
  const { t } = useI18n();
  const theme = useTheme();
  const c = theme.colors;
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [memory, setMemory] = useState<ChatMemory>(EMPTY_MEMORY);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const listRef = useRef<FlatList | null>(null);

  const append = (m: ChatMessage) => setMessages((prev) => [...prev, m]);
  const scrollToEnd = () => setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 50);

  const sendText = useCallback(
    async (raw: string) => {
      const text = raw.trim().slice(0, projectsApi.CHAT_TURN_MAX_CHARS);
      if (!text || sending) return;
      const all = [...sendableTurns(messages), { role: 'user' as const, text }];
      const from = sendStart(all.length, memory);
      append({ id: newId(), role: 'user', text });
      setInput('');
      setSending(true);
      scrollToEnd();
      try {
        const res = await projectsApi.sendChatMessage(all.slice(from), memory);
        append({ id: newId(), role: 'model', text: res.reply, parts: res.parts });
        setMemory((m) => nextMemory(m, from, res));
      } catch {
        append({ id: newId(), role: 'model', text: t('projects.assistant.error'), isError: true });
      } finally {
        setSending(false);
        scrollToEnd();
      }
    },
    [messages, memory, sending, t],
  );

  const sendImage = useCallback(
    async (res: PickResult) => {
      if (res.status === 'denied') {
        toast.error(t('common.media.permissionCamera'));
        return;
      }
      if (res.status !== 'picked' || sending) return;
      const caption = input.trim().slice(0, projectsApi.CHAT_TURN_MAX_CHARS);
      const all = [...sendableTurns(messages), { role: 'user' as const, text: caption }];
      const from = sendStart(all.length, memory);
      const picked = res.images[0];
      append({ id: newId(), role: 'user', text: caption || t('projects.assistant.photoSent'), imageUri: picked.uri });
      setInput('');
      setSending(true);
      scrollToEnd();
      try {
        // The chat endpoint caps images at 6 MB; the standard photo compression keeps it far below.
        const file = await compressImage(picked, 'photo');
        const reply = await projectsApi.sendChatImage(file, caption, all.slice(from, -1), memory);
        append({ id: newId(), role: 'model', text: reply.reply, parts: reply.parts });
        setMemory((m) => nextMemory(m, from, reply));
      } catch {
        append({ id: newId(), role: 'model', text: t('projects.assistant.imageError'), isError: true });
      } finally {
        setSending(false);
        scrollToEnd();
      }
    },
    [input, messages, memory, sending, t],
  );

  const attach = () =>
    Alert.alert(t('projects.assistant.photoTitle'), t('projects.assistant.photoHint'), [
      { text: t('common.media.takePhoto'), onPress: () => void takePhoto().then(sendImage) },
      { text: t('common.media.pickFromGallery'), onPress: () => void pickImages(1).then(sendImage) },
      { text: t('common.cancel'), style: 'cancel' },
    ]);

  const canSend = input.trim().length > 0 && !sending;

  const composer = (
    <View style={[styles.composer, { gap: theme.spacing.sm }]}>
      <Pressable
        onPress={attach}
        disabled={sending}
        accessibilityRole="button"
        accessibilityLabel={t('projects.assistant.attachPhoto')}
        style={[styles.iconBtn, { borderColor: c.border, borderRadius: theme.radius.full, opacity: sending ? 0.5 : 1 }]}
      >
        <Icon name="camera-outline" size={22} color={c.primary} />
      </Pressable>
      <TextInput
        value={input}
        onChangeText={setInput}
        placeholder={t('projects.assistant.placeholder')}
        placeholderTextColor={c.textMuted}
        multiline
        maxLength={projectsApi.CHAT_TURN_MAX_CHARS}
        accessibilityLabel={t('projects.assistant.placeholder')}
        style={[styles.input, { color: c.text, borderColor: c.border, backgroundColor: c.background, borderRadius: theme.radius.lg * 2, fontSize: theme.fontSize.md }]}
      />
      <Pressable
        onPress={() => void sendText(input)}
        disabled={!canSend}
        accessibilityRole="button"
        accessibilityLabel={t('common.send')}
        accessibilityState={{ disabled: !canSend }}
        style={[styles.iconBtn, { backgroundColor: canSend ? c.primary : c.muted, borderColor: 'transparent', borderRadius: theme.radius.full }]}
      >
        <Icon name="send" size={20} color={canSend ? c.onPrimary : c.textMuted} flipRTL />
      </Pressable>
    </View>
  );

  return (
    <Screen padded={false} footer={composer}>
      <Stack.Screen options={{ title: t('projects.screens.assistant') }} />
      <FlatList
        ref={listRef}
        data={messages}
        keyExtractor={(m: ChatMessage) => m.id}
        contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.md, flexGrow: 1 }}
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}
        renderItem={({ item }: { item: ChatMessage }) => <ChatBubble message={item} />}
        ListEmptyComponent={
          <View style={{ gap: theme.spacing.md, paddingTop: theme.spacing.xl }}>
            <Icon name="sparkles-outline" size={40} color={c.electric} />
            <Text variant="heading">{t('projects.assistant.welcomeTitle')}</Text>
            <Text variant="caption">{t('projects.assistant.welcome')}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm }}>
              {SUGGESTIONS.map((k) => (
                <Chip key={k} label={t(`projects.assistant.${k}`)} onPress={() => void sendText(t(`projects.assistant.${k}`))} />
              ))}
            </View>
          </View>
        }
        ListFooterComponent={sending ? <Loading inline label={t('projects.assistant.thinking')} /> : null}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  composer: { flexDirection: 'row', alignItems: 'flex-end' },
  iconBtn: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  input: { flex: 1, minHeight: 48, maxHeight: 120, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 12, textAlignVertical: 'center' },
});
