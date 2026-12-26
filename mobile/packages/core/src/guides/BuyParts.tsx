/**
 * What to buy once a fault is proven: the parts a guide names, with the store's own products under the fault itself.
 * Only where the app sells (the customer's): a trader's app has no shop, so there the guide only teaches.
 */
import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { listParts, type FoundPart } from '../api/parts';
import { useApi } from '../hooks/useApi';
import { useI18n } from '../i18n/I18nProvider';
import { Text } from '../ui/Text';
import { WANTS, wantParam, type Want, type WantKey } from './content/buy';
import { useGuideNav } from './nav';
import { PartsRow } from './PartsRow';

const Parts = createContext<{ found: Partial<Record<WantKey, FoundPart | null>>; loading: boolean; guide: string }>({ found: {}, loading: false, guide: '' });

/** Asks the store once for every part a guide names. Offline, the parts are still there by name. */
export function PartsProvider({ wants, guide, children }: { wants: WantKey[]; /** Its short name, said in a request. */ guide: string; children: ReactNode }) {
  const nav = useGuideNav();
  const asked = useMemo(() => wants.flatMap((key) => {
    const param = wantParam(WANTS[key] as Want);
    return param ? [{ key, param }] : [];
  }), [wants]);
  const { data, loading } = useApi((signal) => listParts(asked.map((a) => a.param), 4, signal), [asked], { enabled: !!nav.openItem && asked.length > 0 });
  const value = useMemo(() => ({ found: Object.fromEntries(asked.map((a, i) => [a.key, data?.[i] ?? null])), loading: loading && !data, guide }), [asked, data, loading, guide]);
  return <Parts.Provider value={value}>{children}</Parts.Provider>;
}

export function BuyParts({ wants, title, note }: { wants?: WantKey[]; title?: string; note?: string }) {
  const { found, loading, guide } = useContext(Parts);
  const nav = useGuideNav();
  const { t } = useI18n();
  const { openItem, openShelf, requestPart } = nav;
  if (!wants?.length || !openItem || !openShelf || !requestPart) return null;
  return (
    <View style={styles.block}>
      <View style={styles.head}>
        <Text variant="subheading" accessibilityRole="header">
          {title ?? t('common.guides.buy.title')}
        </Text>
        <Text variant="caption" tone="muted">
          {note ?? t('common.guides.buy.note')}
        </Text>
      </View>
      <PartsRow
        bleed={16}
        loading={loading}
        entries={wants.map((key) => ({ key, name: WANTS[key].nameAr, found: found[key], onAsk: () => requestPart(WANTS[key].nameAr, guide) }))}
        onItem={openItem}
        onShelf={openShelf}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: 12 },
  head: { gap: 2 },
});
