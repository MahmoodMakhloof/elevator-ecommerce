/**
 * «عنوان التوصيل» at checkout. A repeat buyer sees where the order goes as one card with
 * «تغيير»; the form shows only for a first order, a new address, or a saved one that misses
 * something the courier needs. «تغيير» lists the saved addresses (choose, delete) with
 * «عنوان جديد» at the end.
 */

import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { Button, Card, Chip, Icon, Input, listSeparator, Modal, Text, useI18n, useTheme, type storeApi } from '@montra/core';
import { GovernoratePicker } from '../components/GovernoratePicker';
import { productName } from '../lib/format';
import type { AddressErrors, AddressFormValue } from './addressForm';

export interface AddressBlockProps {
  value: AddressFormValue;
  errors: AddressErrors;
  onChange: (patch: Partial<AddressFormValue>) => void;
  sections: storeApi.ShippingSection[];
  saved: storeApi.SavedAddress[];
  /** The saved address in use (null: typed here). */
  savedId: string | null;
  onPick: (a: storeApi.SavedAddress) => void;
  onDelete: (a: storeApi.SavedAddress) => void;
  /** Empties the form for another address. */
  onNew: () => void;
  /** The form is open (else the card). */
  editing: boolean;
  onEdit: () => void;
  saveIt: boolean;
  onSaveIt: (on: boolean) => void;
}

export function AddressBlock(props: AddressBlockProps) {
  const { value, sections, saved, savedId, onPick, onDelete, onNew, editing, onEdit } = props;
  const { t, locale } = useI18n();
  const theme = useTheme();
  const c = theme.colors;
  const [sheet, setSheet] = useState(false);
  const section = sections.find((s) => s.id === value.sectionId);
  const line = (a: { street: string; city: string; governorate: string }) => [a.street, a.city, a.governorate].filter(Boolean).join(listSeparator());

  const confirmDelete = (a: storeApi.SavedAddress) =>
    Alert.alert(t('store.checkout.deleteAddressTitle'), a.label, [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('common.delete'), style: 'destructive', onPress: () => onDelete(a) },
    ]);

  return (
    <>
      {editing ? (
        <AddressForm {...props} onChoose={saved.length > 0 ? () => setSheet(true) : undefined} />
      ) : (
        <Card style={styles.card}>
          <Icon name="location-outline" size={22} color={c.actionText} />
          <View style={styles.body}>
            <Text variant="bodyStrong" numberOfLines={1}>
              {value.fullName}
            </Text>
            <Text variant="caption">{line({ ...value, governorate: section ? productName(section, locale) : value.governorate })}</Text>
            <Text variant="caption" tabular style={styles.phone}>
              {value.phone}
            </Text>
            <Pressable onPress={onEdit} accessibilityRole="button" hitSlop={8} style={({ pressed }) => [styles.edit, pressed && styles.pressed]}>
              <Text variant="label" tone="link">
                {t('store.checkout.editAddress')}
              </Text>
            </Pressable>
          </View>
          <Button label={t('store.checkout.changeAddress')} accessibilityLabel={`${t('store.checkout.changeAddress')}: ${t('store.checkout.addressTitle')}`} variant="outline" size="sm" onPress={() => setSheet(true)} />
        </Card>
      )}

      <Modal visible={sheet} onClose={() => setSheet(false)} title={t('store.checkout.savedAddresses')}>
        <View accessibilityRole="radiogroup">
          {saved.map((a, i) => {
            const on = a.id === savedId && !editing;
            return (
              <View key={a.id} style={[styles.option, i > 0 && { borderTopWidth: 1, borderTopColor: c.divider }]}>
                <Pressable
                  onPress={() => {
                    onPick(a);
                    setSheet(false);
                  }}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={`${t('store.checkout.useAddress', { label: a.label })}${listSeparator()}${line(a)}`}
                  style={({ pressed }) => [styles.pick, pressed && styles.pressed]}
                >
                  <Icon name={on ? 'radio-button-on' : 'radio-button-off'} size={22} color={on ? c.action : c.textMuted} />
                  <View style={styles.body}>
                    <Text variant="bodyStrong" numberOfLines={1}>
                      {a.label}
                    </Text>
                    <Text variant="caption" numberOfLines={2}>
                      {line(a)}
                    </Text>
                  </View>
                </Pressable>
                <Pressable onPress={() => confirmDelete(a)} accessibilityRole="button" accessibilityLabel={t('store.checkout.deleteAddress', { label: a.label })} style={styles.remove}>
                  <Icon name="trash-outline" size={20} color={c.textMuted} />
                </Pressable>
              </View>
            );
          })}
          <Button
            label={t('store.checkout.newAddress')}
            variant="outline"
            icon="add"
            onPress={() => {
              onNew();
              setSheet(false);
            }}
            style={styles.add}
            fullWidth
          />
        </View>
      </Modal>
    </>
  );
}

function AddressForm({ value, errors, onChange, sections, saveIt, onSaveIt, onChoose }: AddressBlockProps & { onChoose?: () => void }) {
  const { t } = useI18n();
  const say = (key?: string) => (key ? t(key) : null);
  return (
    <>
      {onChoose ? <Button label={t('store.checkout.savedAddresses')} variant="ghost" size="sm" icon="location-outline" onPress={onChoose} style={styles.start} /> : null}
      <Input label={t('store.checkout.fullName')} value={value.fullName} onChangeText={(v) => onChange({ fullName: v })} error={say(errors.fullName)} autoComplete="name" maxLength={120} />
      <Input label={t('store.checkout.phone')} value={value.phone} onChangeText={(v) => onChange({ phone: v })} error={say(errors.phone)} keyboardType="phone-pad" autoComplete="tel" ltr maxLength={20} />
      <GovernoratePicker sections={sections} value={value.sectionId} onChange={(s) => onChange({ sectionId: s.id, governorate: s.name })} error={say(errors.governorate)} />
      <Input label={t('store.checkout.city')} value={value.city} onChangeText={(v) => onChange({ city: v })} error={say(errors.city)} maxLength={120} />
      <Input label={t('store.checkout.street')} value={value.street} onChangeText={(v) => onChange({ street: v })} error={say(errors.street)} hint={t('store.checkout.streetHint')} maxLength={300} />
      <Input label={`${t('store.checkout.landmark')} (${t('common.optional')})`} value={value.landmark} onChangeText={(v) => onChange({ landmark: v })} maxLength={200} />
      <Chip label={t('store.checkout.saveAddress')} selected={saveIt} onPress={() => onSaveIt(!saveIt)} icon="bookmark-outline" />
    </>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  body: { flex: 1, gap: 2 },
  phone: { writingDirection: 'ltr' },
  edit: { alignSelf: 'flex-start', minHeight: 32, justifyContent: 'center' },
  option: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  pick: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingVertical: 10 },
  remove: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  add: { marginTop: 12 },
  start: { alignSelf: 'flex-start' },
  pressed: { opacity: 0.6 },
});
