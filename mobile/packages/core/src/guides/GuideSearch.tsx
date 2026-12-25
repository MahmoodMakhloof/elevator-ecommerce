/**
 * Search field of the guides hub, on the ink hero. Filtering is local and
 * instant (static content): every keystroke updates the results. The field is
 * the shared core SearchField (Android-safe text metrics).
 */

import { useI18n } from '../i18n/I18nProvider';
import { SearchField } from '../ui/SearchField';

export function GuideSearch({ value, onChangeText }: { value: string; onChangeText: (v: string) => void }) {
  const { t } = useI18n();
  return <SearchField value={value} onChangeText={onChangeText} placeholder={t('common.guides.hub.searchPlaceholder')} clearLabel={t('common.guides.hub.clear')} />;
}
