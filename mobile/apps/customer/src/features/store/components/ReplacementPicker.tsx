/**
 * OWNER: agent "customer-store".
 * Sheet to pick a different catalogue item as an exchange replacement
 * (same search endpoint as the catalogue, first page only — enough to find
 * a named part; the customer refines by typing).
 */

import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ListItem, Loading, Modal, storeApi, Text, useI18n } from '@montra/core';
import { productImage, productName } from '../lib/format';
import { ProductImage } from './ProductImage';
import { SearchInput } from './SearchBar';

export function ReplacementPicker({ visible, onClose, onPick }: { visible: boolean; onClose: () => void; onPick: (item: storeApi.StoreItem) => void }) {
  const { t, locale } = useI18n();
  const [text, setText] = useState('');
  const [results, setResults] = useState<storeApi.StoreItem[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!visible) return;
    const q = text.trim();
    if (q.length < 2) {
      setResults([]);
      return;
    }
    const ac = new AbortController();
    const timer = setTimeout(() => {
      setLoading(true);
      storeApi
        .listItems({ search: q, limit: 20 }, ac.signal)
        .then((r) => setResults(r.items))
        .catch(() => setResults([]))
        .finally(() => !ac.signal.aborted && setLoading(false));
    }, 400);
    return () => {
      clearTimeout(timer);
      ac.abort();
    };
  }, [text, visible]);

  return (
    <Modal visible={visible} onClose={onClose} title={t('store.returns.pickReplacement')}>
      <SearchInput value={text} onChangeText={setText} onSubmit={() => undefined} autoFocus />
      {loading ? <Loading inline /> : null}
      {!loading && text.trim().length >= 2 && results.length === 0 ? <Text variant="caption">{t('store.search.noResults', { q: text.trim() })}</Text> : null}
      <View style={styles.list}>
        {results.map((item) => (
          <ListItem
            key={item.id}
            title={productName(item, locale)}
            leading={<ProductImage uri={productImage(item.images)} size={40} />}
            chevron={false}
            onPress={() => {
              onPick(item);
              onClose();
            }}
          />
        ))}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({ list: { gap: 4 } });
