import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, RefreshControl, ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';
import { useTheme } from './theme';

export interface ScreenProps {
  children: ReactNode;
  /** Wrap content in a ScrollView. Use FlatList screens with scroll=false. */
  scroll?: boolean;
  /** Pull-to-refresh (scroll screens only). */
  refreshing?: boolean;
  onRefresh?: () => void;
  /** Standard horizontal/vertical padding. Default true. */
  padded?: boolean;
  /**
   * Safe-area edges to pad. Default none: stack and tab headers already
   * handle the top, the tab bar the bottom. Use ['top'] on header-less screens.
   */
  edges?: Edge[];
  /** Pinned under the content (e.g. a primary action bar). */
  footer?: ReactNode;
  contentStyle?: StyleProp<ViewStyle>;
  testID?: string;
}

export function Screen({
  children,
  scroll = false,
  refreshing = false,
  onRefresh,
  padded = true,
  edges = [],
  footer,
  contentStyle,
  testID,
}: ScreenProps) {
  const theme = useTheme();
  const padding = padded ? { padding: theme.spacing.lg, gap: theme.spacing.lg } : null;

  const body = scroll ? (
    <ScrollView
      style={styles.flex}
      contentContainerStyle={[padding, styles.grow, contentStyle]}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        onRefresh ? (
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.colors.electric} colors={[theme.colors.electric]} />
        ) : undefined
      }
    >
      {children}
    </ScrollView>
  ) : (
    <View style={[styles.flex, padding, contentStyle]}>{children}</View>
  );

  return (
    <SafeAreaView testID={testID} edges={edges} style={[styles.flex, { backgroundColor: theme.colors.background }]}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {body}
        {footer ? (
          <View style={[styles.footer, { borderTopColor: theme.colors.border, backgroundColor: theme.colors.card, padding: theme.spacing.lg }]}>
            {footer}
          </View>
        ) : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  grow: { flexGrow: 1 },
  footer: { borderTopWidth: StyleSheet.hairlineWidth },
});
