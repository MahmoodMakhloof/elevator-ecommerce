import { View } from 'react-native';
import { Icon, Text, useTheme, listSeparator } from '@montra/core';

export type StepState = 'done' | 'current' | 'upcoming' | 'failed';

/**
 * Compact horizontal progress (assigned → shipped → delivered). Order of the
 * row follows the layout direction, so it reads right-to-left in Arabic.
 */
export function Steps({ steps, label }: { steps: Array<{ label: string; state: StepState }>; label: string }) {
  const theme = useTheme();
  const c = theme.colors;
  const color = (s: StepState) => (s === 'done' ? c.success : s === 'current' ? c.electric : s === 'failed' ? c.danger : c.borderStrong);
  return (
    <View
      accessible
      accessibilityLabel={`${label}: ${steps.map((s) => s.label).join(listSeparator())}`}
      style={{ flexDirection: 'row', alignItems: 'flex-start' }}
    >
      {steps.map((s, i) => (
        <View key={s.label} style={{ flex: 1, alignItems: 'center', gap: 6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch' }}>
            <View style={{ flex: 1, height: 2, backgroundColor: i === 0 ? 'transparent' : color(s.state) }} />
            <View
              style={{
                width: 28,
                height: 28,
                borderRadius: 14,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: s.state === 'upcoming' ? c.muted : color(s.state),
              }}
            >
              <Icon
                name={s.state === 'done' ? 'checkmark' : s.state === 'failed' ? 'close' : s.state === 'current' ? 'ellipse' : 'ellipse-outline'}
                size={s.state === 'current' ? 10 : 16}
                color={s.state === 'upcoming' ? c.textMuted : '#FFFFFF'}
              />
            </View>
            <View style={{ flex: 1, height: 2, backgroundColor: i === steps.length - 1 ? 'transparent' : color(steps[i + 1].state) }} />
          </View>
          <Text variant="small" center tone={s.state === 'upcoming' ? 'muted' : 'default'}>
            {s.label}
          </Text>
        </View>
      ))}
    </View>
  );
}
