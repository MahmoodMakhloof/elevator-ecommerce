/**
 * «مساعد مونترا» in the business app (trader / factory, owners and team
 * members). Same assistant as the customer app (POST /chat/message): it reads
 * the inbox, summarizes requests, prepares offers and lists shop / cabin
 * orders. Anything that sends or changes something runs only after the user
 * taps «تأكيد» on its card (POST /chat/actions/:id/confirm). A team member
 * acts for the chosen business within its role: the API client already sends
 * X-Business-Id. Links open business-app screens only.
 *
 * Signed-in transcripts are kept on the server, so only the last turns are
 * sent (below the summarizing threshold — no client-side memory protocol).
 *
 * `?q=` (the inbox's «اسأل مساعد مونترا» field) is sent once as the first question.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Stack, useLocalSearchParams } from 'expo-router';
import { FlatList, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Chip, Icon, Loading, Screen, Text, projectsApi, useI18n, useTheme, useFontStyle } from '@montra/core';
import { ChatCards } from '../src/features/assistant/ChatCards';
import { RichText } from '../src/features/assistant/RichText';

interface Msg {
  id: string;
  role: 'user' | 'model';
  text: string;
  cards?: projectsApi.ChatCard[];
  isError?: boolean;
}

const SENT_TURNS = 14;
const SUGGESTIONS = ['s1', 's2', 's3'] as const;
let seq = 0;
const newId = () => `b${Date.now()}-${seq++}`;

export default function BusinessAssistantScreen() {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const font = useFontStyle();
  const c = theme.colors;
  const [messages, setMessages] = useState<Msg[]>([]);
  const [conversationId, setConversationId] = useState<string | undefined>(undefined);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const listRef = useRef<FlatList | null>(null);

  const append = (m: Msg) => setMessages((prev) => [...prev, m]);
  const scrollToEnd = () => setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 50);

  const send = useCallback(
    async (raw: string) => {
      const text = raw.trim().slice(0, projectsApi.CHAT_TURN_MAX_CHARS);
      if (!text || sending) return;
      const turns = [...messages.filter((m) => !m.isError).map((m) => ({ role: m.role, text: m.text.slice(0, projectsApi.CHAT_TURN_MAX_CHARS) })), { role: 'user' as const, text }].slice(-SENT_TURNS);
      if (turns[0]?.role === 'model') turns.shift();
      append({ id: newId(), role: 'user', text });
      setInput('');
      setSending(true);
      scrollToEnd();
      try {
        const res = await projectsApi.sendChatMessage(turns, { conversationId, summary: null, locale: locale === 'en' ? 'en' : 'ar' });
        append({ id: newId(), role: 'model', text: res.reply, cards: res.cards });
        if (res.conversationId) setConversationId(res.conversationId);
      } catch {
        append({ id: newId(), role: 'model', text: t('shared.assistant.error'), isError: true });
      } finally {
        setSending(false);
        scrollToEnd();
      }
    },
    [messages, sending, conversationId, locale, t],
  );

  // The inbox field opens this screen with its question: send it once.
  const { q } = useLocalSearchParams<{ q?: string }>();
  const askedRef = useRef(false);
  useEffect(() => {
    if (askedRef.current || typeof q !== 'string' || !q.trim()) return;
    askedRef.current = true;
    void send(q);
  }, [q, send]);

  const onActionResult = (r: projectsApi.ChatActionResult) => {
    if (r.status === 'DONE') {
      append({ id: newId(), role: 'model', text: r.message, cards: r.cards });
      scrollToEnd();
    }
  };

  const canSend = input.trim().length > 0 && !sending;

  const composer = (
    <View style={[styles.composer, { gap: theme.spacing.sm }]}>
      <TextInput
        value={input}
        onChangeText={setInput}
        placeholder={t('shared.assistant.placeholder')}
        placeholderTextColor={c.textMuted}
        multiline
        maxLength={projectsApi.CHAT_TURN_MAX_CHARS}
        accessibilityLabel={t('shared.assistant.placeholder')}
        style={[styles.input, { color: c.text, borderColor: c.border, backgroundColor: c.background, borderRadius: theme.radius.lg * 2, fontSize: theme.fontSize.md, includeFontPadding: false }, font('400')]}
      />
      <Pressable
        onPress={() => void send(input)}
        disabled={!canSend}
        accessibilityRole="button"
        accessibilityLabel={t('common.send')}
        accessibilityState={{ disabled: !canSend }}
        style={[styles.iconBtn, { backgroundColor: canSend ? c.primary : c.muted, borderRadius: theme.radius.full }]}
      >
        <Icon name="send" size={20} color={canSend ? c.onPrimary : c.textMuted} flipRTL />
      </Pressable>
    </View>
  );

  return (
    <Screen padded={false} footer={composer}>
      <Stack.Screen options={{ title: t('shared.assistant.title') }} />
      <FlatList
        ref={listRef}
        data={messages}
        keyExtractor={(m: Msg) => m.id}
        contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.md, flexGrow: 1 }}
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}
        renderItem={({ item }: { item: Msg }) => {
          const mine = item.role === 'user';
          return (
            <View style={{ gap: theme.spacing.sm, alignItems: mine ? 'flex-end' : 'flex-start' }}>
              <View
                accessible
                accessibilityLabel={`${mine ? t('shared.assistant.you') : t('shared.assistant.title')}: ${item.text}`}
                style={[
                  styles.bubble,
                  {
                    backgroundColor: item.isError ? c.dangerSoft : mine ? c.primary : c.card,
                    borderColor: mine ? c.primary : c.border,
                    borderRadius: theme.radius.lg * 2,
                    borderBottomEndRadius: mine ? theme.radius.sm : theme.radius.lg * 2,
                    borderBottomStartRadius: mine ? theme.radius.lg * 2 : theme.radius.sm,
                  },
                ]}
              >
                {!mine && !item.isError ? (
                  <RichText text={item.text} />
                ) : (
                  <Text variant="body" tone={item.isError ? 'danger' : 'inverse'} selectable>
                    {item.text}
                  </Text>
                )}
              </View>
              {item.cards?.length ? <ChatCards cards={item.cards} onActionResult={onActionResult} /> : null}
            </View>
          );
        }}
        ListEmptyComponent={
          <View style={{ gap: theme.spacing.md, paddingTop: theme.spacing.xl }}>
            <Icon name="chatbubble-ellipses-outline" size={40} color={c.electric} style={{ alignSelf: 'flex-start' }} />
            <Text variant="heading">{t('shared.assistant.welcomeTitle')}</Text>
            <Text variant="caption">{t('shared.assistant.welcome')}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm }}>
              {SUGGESTIONS.map((k) => (
                <Chip key={k} label={t(`shared.assistant.${k}`)} onPress={() => void send(t(`shared.assistant.${k}`))} />
              ))}
            </View>
          </View>
        }
        ListFooterComponent={sending ? <Loading inline label={t('shared.assistant.thinking')} /> : null}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  composer: { flexDirection: 'row', alignItems: 'flex-end' },
  iconBtn: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  input: { flex: 1, minHeight: 48, maxHeight: 120, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 12, textAlignVertical: 'center' },
  bubble: { maxWidth: '85%', paddingHorizontal: 14, paddingVertical: 10, borderWidth: 1, gap: 8 },
});
