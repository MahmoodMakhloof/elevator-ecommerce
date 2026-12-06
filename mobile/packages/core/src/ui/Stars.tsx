import { Pressable, View } from 'react-native';
import { useI18n } from '../i18n/I18nProvider';
import { Icon } from './Icon';
import { useTheme } from './theme';

export interface StarsProps {
  /** 0–5, halves rendered. */
  rating: number;
  size?: number;
  /** Makes the stars tappable (rating an offer). */
  onChange?: (rating: number) => void;
}

export function Stars({ rating, size = 16, onChange }: StarsProps) {
  const theme = useTheme();
  const { t } = useI18n();
  const value = Math.max(0, Math.min(5, rating || 0));
  const stars = [1, 2, 3, 4, 5].map((i) => {
    // Tappable stars are 44×44 each (touch ≥ 44), so they need no gap or hitSlop.
    // v2 (T-Deal): filled amber stars, empty ones filled #E1E4EB (not outlined).
    const name = value >= i ? 'star' : value >= i - 0.5 ? 'star-half' : 'star';
    const empty = value < i - 0.5;
    // Half stars are drawn left-filled; mirror them in RTL so they fill from the start side.
    const icon = <Icon name={name} size={size} color={empty ? theme.colors.border : theme.colors.star} flipRTL={name === 'star-half'} />;
    if (!onChange) return <View key={i}>{icon}</View>;
    return (
      <Pressable
        key={i}
        onPress={() => onChange(i)}
        accessibilityRole="button"
        accessibilityLabel={t('common.a11y.rate', { rating: i })}
        accessibilityState={{ selected: Math.round(value) === i }}
        style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}
      >
        {icon}
      </Pressable>
    );
  });
  return (
    <View
      style={{ flexDirection: 'row', alignItems: 'center', gap: onChange ? 0 : 1 }}
      accessible={!onChange}
      accessibilityLabel={onChange ? undefined : t('common.a11y.rating', { rating: value.toFixed(1) })}
    >
      {stars}
    </View>
  );
}
