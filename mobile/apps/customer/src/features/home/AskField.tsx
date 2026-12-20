/**
 * «اسأل مساعد مونترا»: one field on the Homes (guest/owner hero and RoleHero).
 * Sends the typed question once to the assistant screen (`?q=`); empty opens it.
 */

import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { Icon, Text, useFontStyle, useI18n, useTheme } from '@montra/core';

export function AskField({ placeholder, testID = 'home-ask' }: { placeholder?: string; testID?: string }) {
  const { t } = useI18n();
  const theme = useTheme();
  const font = useFontStyle();
  const c = theme.colors;
  const [question, setQuestion] = useState('');

  const ask = () => {
    const q = question.trim();
    setQuestion('');
    router.push(q ? { pathname: '/project/assistant', params: { q } } : '/project/assistant');
  };

  return (
    <View style={[styles.ask, { backgroundColor: c.card, borderColor: c.borderStrong, borderRadius: theme.radius.md }]}>
      <Icon name="chatbubble-ellipses-outline" size={22} color={c.action} />
      <TextInput
        value={question}
        onChangeText={setQuestion}
        onSubmitEditing={ask}
        placeholder={placeholder ?? t('roleHome.customer.askPlaceholder')}
        placeholderTextColor={c.textMuted}
        accessibilityLabel={t('roleHome.customer.askLabel')}
        returnKeyType="send"
        maxLength={500}
        style={[styles.input, { color: c.text }, font('400')]}
        testID={`${testID}-input`}
      />
      <Pressable
        onPress={ask}
        accessibilityRole="button"
        accessibilityLabel={t('roleHome.customer.askLabel')}
        style={({ pressed }) => [styles.askBtn, { backgroundColor: pressed ? c.primary : c.action, borderRadius: theme.radius.sm }]}
        testID={`${testID}-submit`}
      >
        <Text variant="label" style={{ color: c.onAction }}>
          {t('roleHome.customer.ask')}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  ask: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 56, paddingStart: 16, paddingEnd: 6, borderWidth: 1 },
  // 15px keeps a long hint whole on narrow phones.
  input: { flex: 1, minHeight: 48, fontSize: 15, textAlign: 'auto' },
  askBtn: { minHeight: 44, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
});
