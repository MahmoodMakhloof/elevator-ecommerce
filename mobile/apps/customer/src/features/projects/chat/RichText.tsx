/**
 * An assistant reply with its basic formatting (bold, line breaks, bullet
 * lists) — parsed by core `parseRichText` into plain strings and rendered as
 * <Text> only, so a reply can never inject markup or links.
 */
import { View } from 'react-native';
import { Text, groupBlocks, parseRichText, useTheme, type RichSpan } from '@montra/core';

export function RichText({ text }: { text: string }) {
  const theme = useTheme();
  const blocks = groupBlocks(parseRichText(text));
  const spans = (list: RichSpan[]) =>
    list.map((s, i) => (
      <Text key={i} variant="body" style={s.bold ? { fontWeight: '700' } : undefined}>
        {s.text}
      </Text>
    ));
  return (
    <View style={{ gap: theme.spacing.xs }}>
      {blocks.map((b, i) =>
        b.kind === 'ul' ? (
          <View key={i} style={{ gap: 2 }}>
            {b.items.map((item, j) => (
              <View key={j} style={{ flexDirection: 'row', gap: theme.spacing.xs }}>
                <Text variant="body" importantForAccessibility="no">
                  •
                </Text>
                <Text variant="body" style={{ flex: 1 }} selectable>
                  {spans(item)}
                </Text>
              </View>
            ))}
          </View>
        ) : (
          <Text key={i} variant="body" selectable>
            {spans(b.spans)}
          </Text>
        ),
      )}
    </View>
  );
}
