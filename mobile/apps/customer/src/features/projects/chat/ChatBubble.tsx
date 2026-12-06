import { Image, ScrollView, StyleSheet, View } from 'react-native';
import { Text, useI18n, useTheme } from '@montra/core';
import type { ChatMessage } from './chatMemory';
import { PartSuggestionCard } from './PartSuggestionCard';
import { ChatCards } from './ChatCards';
import { RichText } from './RichText';
import type { projectsApi } from '@montra/core';

/** One chat turn: user bubbles at the end side, assistant at the start, part cards and action cards under replies. */
export function ChatBubble({ message, onActionResult }: { message: ChatMessage; onActionResult?: (r: projectsApi.ChatActionResult) => void }) {
  const { t } = useI18n();
  const theme = useTheme();
  const c = theme.colors;
  const mine = message.role === 'user';
  return (
    <View style={{ gap: theme.spacing.sm, alignItems: mine ? 'flex-end' : 'flex-start' }}>
      <View
        accessible
        accessibilityLabel={`${mine ? t('projects.assistant.you') : t('projects.assistant.name')}: ${message.text}`}
        style={[
          styles.bubble,
          {
            backgroundColor: message.isError ? c.dangerSoft : mine ? c.primary : c.card,
            borderColor: mine ? c.primary : c.border,
            borderRadius: theme.radius.lg * 2,
            borderBottomEndRadius: mine ? theme.radius.sm : theme.radius.lg * 2,
            borderBottomStartRadius: mine ? theme.radius.lg * 2 : theme.radius.sm,
          },
        ]}
      >
        {message.imageUri ? <Image source={{ uri: message.imageUri }} style={[styles.image, { borderRadius: theme.radius.md }]} accessibilityIgnoresInvertColors /> : null}
        {message.text && !mine && !message.isError ? (
          <RichText text={message.text} />
        ) : message.text ? (
          <Text variant="body" tone={message.isError ? 'danger' : mine ? 'inverse' : 'default'} selectable>
            {message.text}
          </Text>
        ) : null}
      </View>
      {message.parts?.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: theme.spacing.sm }} style={{ alignSelf: 'stretch' }}>
          {message.parts.map((p) => (
            <PartSuggestionCard key={p.itemId} part={p} />
          ))}
        </ScrollView>
      ) : null}
      {message.cards?.length ? <ChatCards cards={message.cards} onActionResult={(r) => onActionResult?.(r)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bubble: { maxWidth: '85%', paddingHorizontal: 14, paddingVertical: 10, borderWidth: 1, gap: 8 },
  image: { width: 200, height: 150 },
});
