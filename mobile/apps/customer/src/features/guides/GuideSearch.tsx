/**
 * Search field of the guides hub, on the ink hero. Filtering is local and
 * instant (static content): every keystroke updates the results. The field is
 * the shared core SearchField (Android-safe text metrics).
 */

import { SearchField, useI18n } from '@montra/core';

export function GuideSearch({ value, onChangeText }: { value: string; onChangeText: (v: string) => void }) {
  const { t } = useI18n();
  return <SearchField value={value} onChangeText={onChangeText} placeholder={t('guides.hub.searchPlaceholder')} clearLabel={t('guides.hub.clear')} />;
}
