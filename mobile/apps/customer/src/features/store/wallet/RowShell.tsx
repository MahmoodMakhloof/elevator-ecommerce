/** The rows of a wallet tab touch inside one white card: `first` / `last` round its corners. */
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { elevation, useTheme } from '@montra/core';

export function RowShell({ first, last, children }: { first: boolean; last: boolean; children: ReactNode }) {
  const theme = useTheme();
  const c = theme.colors;
  const r = theme.radius.lg;
  return (
    <View
      style={[
        styles.shell,
        { backgroundColor: c.card, borderTopStartRadius: first ? r : 0, borderTopEndRadius: first ? r : 0, borderBottomStartRadius: last ? r : 0, borderBottomEndRadius: last ? r : 0 },
        elevation(1),
      ]}
    >
      <View style={!first && { borderTopWidth: 1, borderTopColor: c.divider }}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({ shell: { marginHorizontal: 16 } });
