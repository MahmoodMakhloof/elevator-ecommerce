/**
 * A price inside a sentence («3 عروض، تبدأ من 4,150 ج.م»): the number bold, the currency
 * light after it (never on a line of its own), in the sentence's own reading order. Use inside a <Text>. A price that
 * stands alone is <Price>, which is always laid out left-to-right.
 */

import { Text, moneyParts, useI18n, useTheme } from '@montra/core';

export function InlineMoney({
  amount,
  currency,
  decimals,
  size = 13,
}: {
  amount: number | string | null | undefined;
  currency: string;
  decimals?: number | null;
  /** The sentence's own font size. */
  size?: number;
}) {
  const { locale } = useI18n();
  const c = useTheme().colors;
  const parts = moneyParts(amount, currency, decimals, locale);
  const number = (
    <Text variant="small" tabular style={{ fontSize: size, fontWeight: '700', color: c.text }}>
      {parts.number}
    </Text>
  );
  return locale === 'ar' ? (
    <>
      {number}
      {`\u00A0${parts.currency}`}
    </>
  ) : (
    <>
      {`${parts.currency}\u00A0`}
      {number}
    </>
  );
}
