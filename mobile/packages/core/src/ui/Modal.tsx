import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal as RNModal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useI18n } from '../i18n/I18nProvider';
import { Icon } from './Icon';
import { Text } from './Text';
import { useTheme } from './theme';

export interface SheetModalProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
  /** Content scrolls inside the sheet (long lists, forms). Default true. */
  scroll?: boolean;
  /** Sticky footer (primary action). */
  footer?: ReactNode;
}

/**
 * Bottom-sheet style modal on RN's Modal — no gesture/reanimated dependency,
 * which keeps the native footprint and APK size small.
 */
export function Modal({ visible, onClose, title, children, scroll = true, footer }: SheetModalProps) {
  const theme = useTheme();
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const c = theme.colors;

  return (
    <RNModal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.root}>
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: c.overlay }]}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={t('common.a11y.close')}
        />
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View
            accessibilityViewIsModal
            style={[
              styles.sheet,
              {
                backgroundColor: c.card,
                borderTopStartRadius: theme.radius.lg * 2,
                borderTopEndRadius: theme.radius.lg * 2,
                paddingBottom: Math.max(insets.bottom, theme.spacing.lg),
              },
            ]}
          >
            <View style={[styles.handle, { backgroundColor: c.borderStrong }]} />
            <View style={[styles.header, { paddingHorizontal: theme.spacing.lg }]}>
              <Text variant="heading" style={styles.title} accessibilityRole="header" numberOfLines={2}>
                {title ?? ''}
              </Text>
              <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('common.a11y.close')}>
                <Icon name="close" size={24} color={c.textMuted} />
              </Pressable>
            </View>
            {scroll ? (
              <ScrollView
                style={styles.body}
                contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.md }}
                keyboardShouldPersistTaps="handled"
              >
                {children}
              </ScrollView>
            ) : (
              <View style={{ padding: theme.spacing.lg, gap: theme.spacing.md }}>{children}</View>
            )}
            {footer ? <View style={{ paddingHorizontal: theme.spacing.lg, paddingTop: theme.spacing.sm }}>{footer}</View> : null}
          </View>
        </KeyboardAvoidingView>
      </View>
    </RNModal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  sheet: { maxHeight: '88%' },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, marginTop: 8, marginBottom: 4 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  title: { flex: 1 },
  body: { flexGrow: 0 },
});
