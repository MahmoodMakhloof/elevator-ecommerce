/**
 * Email sign-in / sign-up (the secondary method; A-Phone with the WhatsApp code
 * stays the default, reached back with the header arrow).
 *   mode=signin: POST /auth/login {client:'app'} (authApi.login, token in the body).
 *   mode=signup: POST /auth/register (the website's /register email tab; it answers
 *                with a cookie only, so authApi.login follows with the same credentials).
 * Then the same continuation as the phone flow: a missing name → A-Profile;
 * a new account → A-Verify for technicians/companies (role from A-Welcome);
 * otherwise finishSignIn (back to the screen that asked, drafts kept).
 * Errors: 401 wrong credentials, 409 email taken, 429 too many attempts, network.
 * «نسيت كلمة المرور؟» opens web /forgot-password (openWebPage, in-app browser tab).
 * The route name starts with "sign-in" so the root path tracker never treats it as a return target.
 * Params: `returnTo`, `from`, `role`, `mode` (signin | signup).
 */

import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import {
  Button,
  Icon,
  Input,
  Text,
  authApi,
  isApiError,
  normalizeDigits,
  toast,
  useI18n,
  useSession,
  useTheme,
} from '@montra/core';
import { finish, goStep, type FlowParams } from '../../src/features/onboarding/flow';
import { OnboardingHeading, OnboardingLayout } from '../../src/features/onboarding/OnboardingLayout';
import { isProRole, onboardingTotal, parseRole, useAppRole } from '../../src/features/onboarding/role';
import { openWebPage } from '../../src/features/account/links';
import { VerifyEmailForm } from '../../src/features/account/VerifyEmailForm';
import { useHardwareBack } from '../../src/features/onboarding/useHardwareBack';

type Mode = 'signin' | 'signup';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD = 10;

export default function EmailSignInScreen() {
  const theme = useTheme();
  const c = theme.colors;
  const { t, locale } = useI18n();
  const params = useLocalSearchParams<{ returnTo?: string; from?: string; role?: string; mode?: string }>();
  const flow: FlowParams = { returnTo: params.returnTo, from: params.from };
  const storedRole = useAppRole((s) => s.chosen);
  const role = parseRole(params.role) ?? storedRole;
  const signIn = useSession((s) => s.signIn);

  const [mode, setMode] = useState<Mode>(params.mode === 'signup' ? 'signup' : 'signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // After an email sign-up: «أدخل رمز التحقق المرسل لبريدك» (skippable), then the usual continuation.
  const [verifyNext, setVerifyNext] = useState<null | (() => void)>(null);
  const inFlight = useRef(false);
  const emailRef = useRef<TextInput>(null);
  const passwordRef = useRef<TextInput>(null);
  const phoneRef = useRef<TextInput>(null);

  useEffect(() => {
    void useAppRole.getState().hydrate();
  }, []);

  const signup = mode === 'signup';
  const cleanEmail = email.trim().toLowerCase();
  const cleanPhone = normalizeDigits(phone).replace(/[^\d+]/g, '');
  const phoneOk = !signup || cleanPhone.length === 0 || cleanPhone.replace(/\D/g, '').length >= 8;
  const valid =
    EMAIL_RE.test(cleanEmail) &&
    (signup ? password.length >= MIN_PASSWORD && name.trim().length >= 2 && phoneOk : password.length > 0);

  const switchMode = () => {
    setMode(signup ? 'signin' : 'signup');
    setError(null);
  };

  const messageFor = (err: unknown): string => {
    if (!isApiError(err)) return t(signup ? 'onboarding.email.signUpFailed' : 'onboarding.email.failed');
    if (err.isNetworkError || err.isTimeout || err.status === 0) return t('common.errors.network');
    if (err.status === 401) return t('onboarding.email.invalidCredentials');
    if (err.status === 409) return t('onboarding.email.emailTaken');
    if (err.status === 429) return t('onboarding.email.tooManyAttempts');
    if (err.status === 400) return t(signup ? 'onboarding.email.invalidSignUp' : 'onboarding.email.invalidCredentials');
    if (err.status >= 500) return t('common.errors.server');
    return t(signup ? 'onboarding.email.signUpFailed' : 'onboarding.email.failed');
  };

  const submit = async () => {
    if (!valid || inFlight.current) return;
    inFlight.current = true;
    setError(null);
    setBusy(true);
    let registered = false;
    try {
      if (signup) {
        await authApi.register({
          name: name.trim(),
          email: cleanEmail,
          password,
          ...(cleanPhone ? { phone: cleanPhone } : {}),
        });
        registered = true;
      }
      const session = await authApi.login(cleanEmail, password);
      await signIn({ token: session.token, user: session.user, traderProfile: session.traderProfile });
      // /auth/login returns a short user (no loginPhone / proType / locale): load the full one.
      await useSession.getState().refreshMe().catch(() => undefined);
      if (signup) void authApi.setLocale(locale).catch(() => undefined);
      const user = useSession.getState().user ?? session.user;

      const proceed = () => {
        if (!user.name?.trim()) {
          goStep('profile', flow, role);
          return;
        }
        if (signup) {
          // The name was given on this form: skip A-Profile, straight to PRO verification if chosen.
          if (isProRole(role)) {
            goStep('verify', flow, role);
            return;
          }
        }
        toast.success(t('common.auth.welcome', { name: user.name }));
        finish(flow);
      };
      if (signup) {
        setVerifyNext(() => proceed);
        return;
      }
      proceed();
    } catch (err) {
      // Account created but the follow-up sign-in failed: switch to sign-in with the fields kept.
      if (registered) {
        setMode('signin');
        setError(t('onboarding.email.createdSignIn'));
      } else setError(messageFor(err));
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  const back = () => goStep('sign-in', flow, parseRole(params.role));
  // Android back is the header button: the number step (after a sign-up: «لاحقًا»).
  useHardwareBack(() => {
    if (busy) return true;
    if (verifyNext) verifyNext();
    else back();
    return true;
  });

  const toggleEye = (
    <Pressable
      onPress={() => setShowPassword((v) => !v)}
      accessibilityRole="button"
      accessibilityLabel={showPassword ? t('onboarding.email.hidePassword') : t('onboarding.email.showPassword')}
      accessibilityState={{ checked: showPassword }}
      hitSlop={4}
      style={styles.eye}
    >
      <Icon name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={20} color={c.textMuted} />
    </Pressable>
  );

  if (verifyNext) {
    return (
      <OnboardingLayout onBack={verifyNext} step={{ n: 1, total: onboardingTotal(role) }}>
        <VerifyEmailForm onDone={verifyNext} onLater={verifyNext} />
      </OnboardingLayout>
    );
  }

  return (
    <OnboardingLayout
      onBack={back}
      step={signup ? { n: 1, total: onboardingTotal(role) } : undefined}
      footer={
        <>
          <Button
            label={signup ? t('onboarding.email.createButton') : t('onboarding.email.signInButton')}
            size="lg"
            fullWidth
            loading={busy}
            disabled={!valid}
            onPress={() => void submit()}
          />
          <Pressable
            onPress={switchMode}
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel={signup ? t('onboarding.email.haveAccount') : t('onboarding.email.createAccount')}
            style={styles.linkBtn}
          >
            <Text variant="label" tone="link" center>
              {signup ? t('onboarding.email.haveAccount') : t('onboarding.email.createAccount')}
            </Text>
          </Pressable>
        </>
      }
    >
      <OnboardingHeading
        title={signup ? t('onboarding.email.signUpTitle') : t('onboarding.email.signInTitle')}
        body={signup ? t('onboarding.email.signUpBody') : t('onboarding.email.signInBody')}
      />

      {error ? (
        <View style={[styles.alert, { backgroundColor: c.dangerSoft, borderRadius: theme.radius.md }]}>
          <Text variant="caption" tone="danger" accessibilityRole="alert" accessibilityLiveRegion="polite">
            {error}
          </Text>
        </View>
      ) : null}

      {signup ? (
        <Input
          label={t('onboarding.email.nameLabel')}
          value={name}
          onChangeText={(v) => {
            setName(v);
            if (error) setError(null);
          }}
          maxLength={100}
          autoComplete="name"
          textContentType="name"
          autoCapitalize="words"
          returnKeyType="next"
          onSubmitEditing={() => emailRef.current?.focus()}
          blurOnSubmit={false}
        />
      ) : null}

      <Input
        ref={emailRef}
        label={t('onboarding.email.emailLabel')}
        placeholder="name@example.com"
        value={email}
        onChangeText={(v) => {
          setEmail(v);
          if (error) setError(null);
        }}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        textContentType={signup ? 'emailAddress' : 'username'}
        autoFocus={!signup}
        returnKeyType="next"
        onSubmitEditing={() => passwordRef.current?.focus()}
        blurOnSubmit={false}
        ltr
      />

      <View>
        <Input
          ref={passwordRef}
          label={t('onboarding.email.passwordLabel')}
          value={password}
          onChangeText={(v) => {
            setPassword(v);
            if (error) setError(null);
          }}
          secureTextEntry={!showPassword}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete={signup ? 'new-password' : 'current-password'}
          textContentType={signup ? 'newPassword' : 'password'}
          returnKeyType={signup ? 'next' : 'go'}
          onSubmitEditing={() => (signup ? phoneRef.current?.focus() : void submit())}
          blurOnSubmit={!signup}
          ltr
          inputStyle={styles.passwordInput}
        />
        {toggleEye}
      </View>
      {signup ? (
        <Text variant="small" tone={password.length > 0 && password.length < MIN_PASSWORD ? 'danger' : 'muted'}>
          {t('onboarding.email.passwordHint', { count: MIN_PASSWORD })}
        </Text>
      ) : (
        <Pressable
          onPress={() => void openWebPage('/forgot-password')}
          accessibilityRole="link"
          accessibilityLabel={t('onboarding.email.forgot')}
          style={[styles.linkBtn, styles.forgot]}
        >
          <Text variant="label" tone="link">
            {t('onboarding.email.forgot')}
          </Text>
        </Pressable>
      )}

      {signup ? (
        <Input
          ref={phoneRef}
          label={t('onboarding.email.phoneLabel')}
          hint={phoneOk ? t('onboarding.email.phoneHint') : undefined}
          error={phoneOk ? null : t('onboarding.email.phoneInvalid')}
          placeholder="+20 10 0000 0000"
          value={phone}
          onChangeText={setPhone}
          keyboardType="phone-pad"
          autoComplete="tel"
          textContentType="telephoneNumber"
          returnKeyType="go"
          onSubmitEditing={() => void submit()}
          ltr
        />
      ) : null}
    </OnboardingLayout>
  );
}

const styles = StyleSheet.create({
  linkBtn: { minHeight: 44, justifyContent: 'center' },
  forgot: { alignSelf: 'flex-start' },
  alert: { padding: 12 },
  // Room for the eye button at the end of the field.
  passwordInput: { paddingEnd: 48 },
  eye: { position: 'absolute', end: 0, bottom: 0, width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
});
