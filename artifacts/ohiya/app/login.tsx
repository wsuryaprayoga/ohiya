import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { reloadAppAsync } from 'expo';
import * as WebBrowser from 'expo-web-browser';
import * as AuthSession from 'expo-auth-session';
import { useSSO } from '@clerk/expo';
import { Image } from 'expo-image';
import { Redirect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { palette } from '@/constants/colors';
import { haptic, Press, T } from '@/components/ui';
import { useAppIdentity } from '@/context/AppIdentityContext';

WebBrowser.maybeCompleteAuthSession();

function useWarmUpBrowser() {
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    void WebBrowser.warmUpAsync();
    return () => {
      void WebBrowser.coolDownAsync();
    };
  }, []);
}

function describeError(err: unknown) {
  const e = err as { errors?: { longMessage?: string; message?: string }[]; message?: string };
  return e?.errors?.[0]?.longMessage ?? e?.errors?.[0]?.message ?? e?.message ?? 'Terjadi kesalahan tak terduga.';
}

export default function Login() {
  const { isDemo } = useAppIdentity();
  return isDemo ? <DemoLogin /> : <GoogleLogin />;
}

function DemoLogin() {
  const { isSignedIn, signInDemo } = useAppIdentity();
  const router = useRouter();

  if (isSignedIn) return <Redirect href="/home" />;
  return (
    <LoginScreen
      demo
      onPress={() => {
        signInDemo();
        router.replace('/home');
      }}
      disabled={false}
      busy={false}
      error={null}
      sessionRecovery={false}
    />
  );
}

function GoogleLogin() {
  useWarmUpBrowser();
  const { startSSOFlow } = useSSO();
  const { isLoaded, isSignedIn } = useAppIdentity();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sessionRecovery, setSessionRecovery] = useState(false);

  if (isLoaded && isSignedIn) return <Redirect href="/home" />;

  const signIn = async () => {
    if (busy) return;
    if (isSignedIn) {
      router.replace('/home');
      return;
    }
    setBusy(true);
    setError(null);
    setSessionRecovery(false);
    try {
      const { createdSessionId, setActive, signUp, authSessionResult } = await startSSOFlow({
        strategy: 'oauth_google',
        // Browsers must finish OAuth on the current web origin. The custom
        // scheme is only registered by the native app, so using it on web
        // leaves Clerk waiting for a callback the browser cannot receive.
        ...(Platform.OS !== 'web'
          ? { redirectUrl: AuthSession.makeRedirectUri({ scheme: 'ohiya', path: 'sso-callback' }) }
          : {}),
      });
      if (createdSessionId && setActive) {
        await setActive({ session: createdSessionId });
        haptic('success');
        router.replace('/home');
        return;
      }
      if (authSessionResult && (authSessionResult.type === 'cancel' || authSessionResult.type === 'dismiss')) {
        setError('Login dibatalkan. Ketuk tombol Google untuk mencoba lagi.');
      } else if (signUp?.status === 'missing_requirements') {
        const fields = signUp.missingFields?.join(', ') || 'data tambahan';
        setError(`Akun Google-mu butuh langkah tambahan (${fields}) yang belum didukung di aplikasi ini. Hubungi pengelola Ohiya!.`);
      } else {
        setError('Login belum selesai. Silakan coba lagi.');
      }
      haptic('warning');
    } catch (err) {
      const details = describeError(err);
      if (/already signed in/i.test(details)) {
        setError('Sesi login sudah aktif, tetapi pratinjau belum memperbarui statusnya. Muat ulang pratinjau untuk melanjutkan.');
        setSessionRecovery(true);
      } else {
        setError(`Login gagal: ${details}`);
      }
      haptic('warning');
    } finally {
      setBusy(false);
    }
  };

  return (
    <LoginScreen
      demo={false}
      onPress={signIn}
      disabled={busy || !isLoaded}
      busy={busy}
      error={error}
      sessionRecovery={sessionRecovery}
    />
  );
}

function LoginScreen({
  demo,
  onPress,
  disabled,
  busy,
  error,
  sessionRecovery,
}: {
  demo: boolean;
  onPress: () => void;
  disabled: boolean;
  busy: boolean;
  error: string | null;
  sessionRecovery: boolean;
}) {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  return (
    <ScrollView
      style={{ backgroundColor: palette.white }}
      contentContainerStyle={[styles.root, { paddingTop: Math.max(insets.top, Platform.OS === 'web' ? 67 : 0) + 40, paddingBottom: Math.max(insets.bottom, Platform.OS === 'web' ? 34 : 0) + 16 }]}
    >
      <Image source={require('@/assets/photos/logo-blue.png')} style={{ width: 148, height: 58 }} contentFit="contain" accessibilityLabel="Ohiya!" />
      <T w="medium" style={styles.title}>
        Mulai Kebiasaan <T w="medium" style={[styles.title, { color: palette.blueDeep }]}>Hidrasimu</T> Dari Sekarang
      </T>
      <T style={styles.sub}>
        {demo
          ? 'Mode demo: tombol Google hanya mockup. Aplikasi akan terbuka sebagai Satria tanpa login Google.'
          : 'Masuk dengan akun Google. Catatan minummu disimpan di perangkat ini, terpisah untuk setiap akun.'}
      </T>

      <View style={{ flex: 1, minHeight: 60 }} />

      {error ? (
        <View style={styles.err} accessibilityLiveRegion="polite">
          <T style={{ color: palette.danger, fontSize: 13, lineHeight: 18 }}>{error}</T>
          {sessionRecovery ? (
            <Press
              testID="reload-after-existing-session"
              onPress={() => {
                if (Platform.OS === 'web') window.location.reload();
                else void reloadAppAsync();
              }}
              haptics="light"
              style={{ alignSelf: 'flex-start', marginTop: 9, paddingVertical: 5, paddingHorizontal: 10, borderRadius: 12, backgroundColor: palette.white }}
            >
              <T w="medium" style={{ color: palette.blueDeep, fontSize: 13 }}>Muat ulang sesi</T>
            </Press>
          ) : null}
        </View>
      ) : null}

      <Press testID="google-login" onPress={onPress} disabled={disabled} haptics="medium" style={styles.google}>
        {busy ? <ActivityIndicator color={palette.blue} /> : <Image source={require('@/assets/photos/g-logo.png')} style={{ width: 24, height: 25 }} />}
        <T style={{ fontSize: 15, color: palette.navy }}>{busy ? 'Menghubungkan ke Google...' : 'Sign in dengan Google'}</T>
      </Press>

      <Press haptics="light" onPress={() => router.push('/onboarding')} style={{ alignSelf: 'center', padding: 14 }}>
        <T w="medium" style={{ color: palette.blue, fontSize: 13 }}>Lihat pengenalan lagi</T>
      </Press>
      <T style={styles.ver}>V 1.0.0</T>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flexGrow: 1, paddingHorizontal: 33 },
  title: { fontSize: 30, color: palette.navy, marginTop: 32, maxWidth: 260, lineHeight: 37 },
  sub: { fontSize: 14, color: palette.gray, marginTop: 14, lineHeight: 20, maxWidth: 320 },
  err: { backgroundColor: palette.dangerSoft, borderRadius: 15, padding: 12, marginBottom: 14 },
  google: {
    height: 52, borderRadius: 50, backgroundColor: palette.white, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 16,
    shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 2, shadowOffset: { width: 0, height: 3 }, elevation: 3,
    borderWidth: Platform.OS === 'web' ? 1 : 0, borderColor: palette.line,
  },
  ver: { textAlign: 'center', fontSize: 13, color: palette.navy, marginTop: 8 },
});
