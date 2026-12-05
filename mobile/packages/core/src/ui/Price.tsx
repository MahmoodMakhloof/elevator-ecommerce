import type { StyleProp, TextStyle } from 'react-native';
import { formatMoney, moneyParts } from '../format';
import { useI18n } from '../i18n/I18nProvider';
import { Text, type TextProps } from './Text';
import { useTheme } from './theme';

export interface PriceProps extends Omit<TextProps, 'children'> {
  amount: number | string | null | undefined;
  currency: string;
  /** Country/currency minor units from the API (currencyDecimals). */
  decimals?: number | null;
  /**
   * v2 big-number layout: the number in this text's style, the currency smaller
   * (13–14 px, 500, muted) after it — «4,150 ج.م». Pass the currency's style.
   */
  currencyStyle?: StyleProp<TextStyle>;
}

/**
 * Money in the right currency and minor units, Latin tabular digits, always
 * laid out left-to-right (doc: «السعر يُكتب direction: ltr»).
 */
export function Price({ amount, currency, decimals, variant = 'bodyStrong', style, currencyStyle, ...rest }: PriceProps) {
  const { locale } = useI18n();
  const theme = useTheme();
  if (currencyStyle) {
    const parts = moneyParts(amount, currency, decimals, locale);
    const cur = (
      <Text variant="caption" style={[{ fontWeight: '500', color: theme.colors.textMuted }, currencyStyle]}>
        {parts.currency}
      </Text>
    );
    // Arabic reads «number currency»; English «currency number» — both left-to-right.
    return (
      <Text variant={variant} tabular {...rest} style={[{ writingDirection: 'ltr' }, style]}>
        {locale === 'ar' ? parts.number : null}
        {locale === 'ar' ? ' ' : null}
        {cur}
        {locale === 'ar' ? null : ' '}
        {locale === 'ar' ? null : parts.number}
      </Text>
    );
  }
  return (
    <Text variant={variant} tabular {...rest} style={[{ writingDirection: 'ltr' }, style]}>
      {formatMoney(amount, currency, decimals, locale)}
    </Text>
  );
}
