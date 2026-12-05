/**
 * The frame of the onboarding screens (A-Phone, A-Otp, A-Profile, A-Verify,
 * A-Status): a 60 px header (back 44×44 at the start, an optional title and an
 * action at the end), the step bar, a calm 20 px body on `bg`, and the primary
 * action in the thumb zone. Content rises in once (reduced motion: instant).
 */

import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Icon, Rise, StepProgress, Text, useI18n, useTheme } from '@montra/core';

export interface OnboardingLayoutProps {
  /** Back / close at the start of the header; omitted = no control. */
  onBack?: () => void;
  backIcon?: 'back' | 'close';
  title?: string;
  /** Element at the end of the header (language switch, «لاحقًا»). */
  headerEnd?: ReactNode;
  step?: { n: number; total: number };
  children: ReactNode;
  footer?: ReactNode;
}

export function OnboardingLayout({ onBack, backIcon = 'back', title, headerEnd, step, children, footer }: OnboardingLayoutProps) {
  const theme = useTheme();
  const { t } = useI18n();
  const c = theme.colors;
  return (
    <SafeAreaView edges={['top', 'bottom']} style={[styles.flex, { backgroundColor: c.background }]}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.header}>
          {onBack ? (
            <Pressable
              onPress={onBack}
              accessibilityRole="button"
              accessibilityLabel={backIcon === 'close' ? t('common.a11y.close') : t('common.back')}
              style={styles.iconBtn}
            >
              {/* «Back» points to the start side: chevron-forward in RTL (flipRTL mirrors it). */}
              <Icon name={backIcon === 'close' ? 'close' : 'chevron-back'} size={24} color={c.text} flipRTL={backIcon !== 'close'} />
            </Pressable>
          ) : (
            <View style={styles.iconSpacer} />
          )}
          <Text variant="subheading" numberOfLines={1} style={styles.title} accessibilityRole={title ? 'header' : undefined}>
            {title ?? ''}
          </Text>
          {headerEnd}
        </View>
        {step ? <StepProgress step={step.n} total={step.total} style={styles.progress} /> : null}
        <ScrollView style={styles.flex} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <Rise style={styles.gap}>{children}</Rise>
        </ScrollView>
        {footer ? <View style={styles.footer}>{footer}</View> : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/** Screen heading block: 24/700 title + one 14 px muted line (ق٥ three levels). */
export function OnboardingHeading({ title, body }: { title: string; body?: ReactNode }) {
  return (
    <View style={styles.heading}>
      <Text variant="title" accessibilityRole="header" style={styles.h1}>
        {title}
      </Text>
      {body ? (
        typeof body === 'string' ? (
          <Text variant="caption" tone="muted">
            {body}
          </Text>
        ) : (
          body
        )
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { height: 60, paddingStart: 8, paddingEnd: 16, flexDirection: 'row', alignItems: 'center', gap: 4 },
  iconBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  iconSpacer: { width: 44, height: 44 },
  title: { flex: 1 },
  progress: { paddingHorizontal: 20 },
  body: { flexGrow: 1, paddingHorizontal: 20, paddingTop: 24, paddingBottom: 24 },
  gap: { gap: 20 },
  heading: { gap: 8 },
  h1: { fontSize: 24, lineHeight: 32 },
  footer: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 16, gap: 8 },
});
