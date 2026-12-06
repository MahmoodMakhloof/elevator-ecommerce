/** Password field with a show / hide toggle (same pattern as EmailSignInForm). */

import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Input, useI18n, type InputProps } from '@montra/core';

export function PasswordInput({ autoComplete, textContentType, ...props }: Omit<InputProps, 'secureTextEntry'> & { autoComplete: 'current-password' | 'new-password' }) {
  const { t } = useI18n();
  const [visible, setVisible] = useState(false);
  return (
    <View>
      <Input
        {...props}
        secureTextEntry={!visible}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete={autoComplete === 'current-password' ? 'current-password' : 'new-password'}
        textContentType={textContentType ?? (autoComplete === 'current-password' ? 'password' : 'newPassword')}
        ltr
      />
      <Button
        label={visible ? t('shared.signIn.hidePassword') : t('shared.signIn.showPassword')}
        icon={visible ? 'eye-off-outline' : 'eye-outline'}
        variant="ghost"
        size="sm"
        onPress={() => setVisible((v) => !v)}
        style={styles.toggle}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  toggle: { alignSelf: 'flex-end' },
});
