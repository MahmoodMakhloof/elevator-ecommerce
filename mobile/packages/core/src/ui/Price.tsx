import { formatMoney } from '../format';
import { useI18n } from '../i18n/I18nProvider';
import { Text, type TextProps } from './Text';

export interface PriceProps extends Omit<TextProps, 'children'> {
  amount: number | string | null | undefined;
  currency: string;
  /** Country/currency minor units from the API (currencyDecimals). */
  decimals?: number | null;
}

/** Money in the right currency and minor units, with Latin digits. */
export function Price({ amount, currency, decimals, variant = 'bodyStrong', ...rest }: PriceProps) {
  const { locale } = useI18n();
  return (
    <Text variant={variant} {...rest}>
      {formatMoney(amount, currency, decimals, locale)}
    </Text>
  );
}
