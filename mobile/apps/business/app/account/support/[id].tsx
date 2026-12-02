/**
 * OWNER: agent "business-factory-shared" — Support ticket thread with replies.
 * Params: `id`.
 *
 * The ticket and its messages are two calls loaded together; the thread polls
 * every 20 s while open so a support reply shows up without pulling. A sent
 * reply is appended from the server response (no duplicate on the next poll:
 * rows are keyed by id). The API refuses replies on CLOSED tickets.
 */

import { useState, type ReactNode } from 'react';
import { Image, KeyboardAvoidingView, Linking, Platform, Pressable, StyleSheet, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import {
  apiErrorMessage,
  assetUrl,
  Button,
  Card,
  cabinApi,
  ErrorState,
  formatDate,
  Input,
  Loading,
  Screen,
  Text,
  toast,
  useApi,
  useI18n,
  usePolling,
  useTheme,
  listSeparator,
} from '@montra/core';
import { TicketStatusBadge } from '../../../src/features/shared/TicketStatusBadge';

export default function SupportTicketScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const ticketId = String(id ?? '');
  const { t, locale } = useI18n();
  const theme = useTheme();
  const [reply, setReply] = useState('');
  const [sending, setSending] = useState(false);

  const { data, error, loading, refreshing, refresh, reload, setData } = useApi(
    async (signal) => {
      const [ticket, messages] = await Promise.all([cabinApi.getTicket(ticketId, signal), cabinApi.listTicketMessages(ticketId, signal)]);
      return { ticket, messages };
    },
    [ticketId],
    { enabled: !!ticketId },
  );
  usePolling(refresh, 20_000, !!data && data.ticket.status !== 'CLOSED');

  const send = async () => {
    const body = reply.trim();
    if (!body || sending) return;
    setSending(true);
    try {
      const msg = await cabinApi.replyToTicket(ticketId, body);
      setReply('');
      setData((prev) =>
        prev
          ? {
              ticket: { ...prev.ticket, status: msg.ticketStatus ?? prev.ticket.status },
              messages: prev.messages.some((m) => m.id === msg.id) ? prev.messages : [...prev.messages, msg],
            }
          : prev,
      );
    } catch (err) {
      toast.error(apiErrorMessage(err, t('shared.support.sendError')));
    } finally {
      setSending(false);
    }
  };

  if (loading) return <Loading />;
  if (error && !data) {
    return (
      <Screen>
        <Stack.Screen options={{ title: t('shared.screens.ticket') }} />
        <ErrorState error={error} onRetry={reload} />
      </Screen>
    );
  }
  if (!data) return null;

  const { ticket, messages } = data;
  const closed = ticket.status === 'CLOSED';
  const attachments = cabinApi.parseAttachments(ticket.attachments);
  const sorted = [...messages].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
      <Screen
        scroll
        refreshing={refreshing}
        onRefresh={refresh}
        footer={
          closed ? (
            <Text variant="caption" center style={{ padding: theme.spacing.lg }}>
              {t('shared.support.closedNote')}
            </Text>
          ) : (
            <View style={[styles.composer, { padding: theme.spacing.md }]}>
              <Input
                containerStyle={styles.flex}
                value={reply}
                onChangeText={setReply}
                placeholder={t('shared.support.replyPlaceholder')}
                accessibilityLabel={t('shared.support.replyPlaceholder')}
                multiline
                maxLength={cabinApi.SUPPORT_MESSAGE_MAX}
              />
              <Button
                label={t('common.send')}
                accessibilityLabel={t('shared.support.sendReply')}
                icon="send"
                variant="electric"
                loading={sending}
                disabled={!reply.trim()}
                onPress={send}
              />
            </View>
          )
        }
      >
        <Stack.Screen options={{ title: ticket.title || t('shared.screens.ticket') }} />
        <View style={styles.head}>
          <Text variant="heading" style={styles.flex}>
            {ticket.title}
          </Text>
          <TicketStatusBadge status={ticket.status} />
        </View>
        <Text variant="small">{t('shared.support.openedOn', { date: formatDate(ticket.createdAt, locale, true) })}</Text>
        {ticket.status === 'RESOLVED' ? (
          <Card>
            <Text variant="caption">{t('shared.support.resolvedNote')}</Text>
          </Card>
        ) : null}

        {/* The ticket's own description is the first bubble, as on the portal. */}
        <Bubble mine author={t('shared.support.you')} body={ticket.message} date={formatDate(ticket.createdAt, locale, true)}>
          {attachments.length ? (
            <View style={styles.attachments} accessibilityLabel={t('shared.support.attachments')}>
              {attachments.map((url, i) => {
                const uri = assetUrl(url) ?? url;
                return (
                  <Pressable
                    key={url}
                    accessibilityRole="imagebutton"
                    accessibilityLabel={t('common.a11y.openImage', { index: i + 1 })}
                    onPress={() => void Linking.openURL(uri).catch(() => undefined)}
                  >
                    <Image source={{ uri }} style={[styles.thumb, { borderRadius: theme.radius.md }]} />
                  </Pressable>
                );
              })}
            </View>
          ) : null}
        </Bubble>

        {sorted.length === 0 ? <Text variant="caption" center>{t('shared.support.noReplies')}</Text> : null}
        {sorted.map((m) => (
          <Bubble
            key={m.id}
            mine={m.isMine}
            author={m.isMine ? t('shared.support.you') : m.authorName || t('shared.support.supportTeam')}
            body={m.body}
            date={formatDate(m.createdAt, locale, true)}
          />
        ))}
      </Screen>
    </KeyboardAvoidingView>
  );
}

function Bubble({ mine, author, body, date, children }: { mine: boolean; author: string; body: string; date: string; children?: ReactNode }) {
  const { colors, radius, spacing } = useTheme();
  return (
    <View
      style={[
        styles.bubble,
        {
          alignSelf: mine ? 'flex-end' : 'flex-start',
          backgroundColor: mine ? colors.accent : colors.card,
          borderColor: colors.border,
          borderRadius: radius.lg,
          padding: spacing.md,
        },
      ]}
      accessible
      accessibilityLabel={`${author}: ${body}${listSeparator()}${date}`}
    >
      <Text variant="label">{author}</Text>
      <Text variant="body">{body}</Text>
      {children}
      <Text variant="small">{date}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  bubble: { maxWidth: '88%', borderWidth: 1, gap: 4 },
  attachments: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  thumb: { width: 88, height: 88 },
});
