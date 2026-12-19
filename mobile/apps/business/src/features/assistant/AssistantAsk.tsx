/**
 * «اسأل مساعد مونترا» at the top of the business inbox (web v12 hero parity):
 * type a question and the assistant opens with it already sent. The floating
 * button (AssistantFab) stays for a blank conversation.
 */
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { Icon, Text, useFontStyle, useI18n, useTheme } from '@montra/core';

export function AssistantAsk() {
  const { t } = useI18n();
  const theme = useTheme();
  const font = useFontStyle();
  const c = theme.colors;
  const [question, setQuestion] = useState('');
  const ask = () => {
    const q = question.trim();
    setQuestion('');
    router.push(q ? { pathname: '/assistant', params: { q } } : '/assistant');
  };
  return (
    <View style={[styles.bar, { backgroundColor: c.card, borderColor: c.borderStrong, borderRadius: theme.radius.md }]}>
      <Icon name="chatbubble-ellipses-outline" size={20} color={c.action} />
      <TextInput
        value={question}
        onChangeText={setQuestion}
        onSubmitEditing={ask}
        placeholder={t('shared.assistant.askPlaceholder')}
        placeholderTextColor={c.textMuted}
        accessibilityLabel={t('shared.assistant.title')}
        returnKeyType="send"
        maxLength={500}
        style={[styles.input, { color: c.text }, font('400')]}
      />
      <Pressable
        onPress={ask}
        accessibilityRole="button"
        accessibilityLabel={t('shared.assistant.open')}
        style={({ pressed }) => [styles.btn, { backgroundColor: pressed ? c.primary : c.action, borderRadius: theme.radius.sm }]}
      >
        <Text variant="label" style={{ color: c.onAction }}>
          {t('shared.assistant.ask')}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 52, paddingStart: 12, paddingEnd: 4, borderWidth: 1 },
  input: { flex: 1, minHeight: 48, fontSize: 15 },
  btn: { minHeight: 44, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center' },
});
