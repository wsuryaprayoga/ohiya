import React, { useEffect, useRef } from 'react';
import { Platform, View } from 'react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ClerkProvider } from '@clerk/expo';
import { tokenCache } from '@clerk/expo/token-cache';
import {
  Fredoka_300Light,
  Fredoka_400Regular,
  Fredoka_500Medium,
  Fredoka_600SemiBold,
  useFonts,
} from '@expo-google-fonts/fredoka';
import { Stack, useRootNavigationState, useRouter } from 'expo-router';
import * as Notifications from 'expo-notifications';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { HydrationProvider } from '@/context/HydrationContext';
import { DutaProvider } from '@/context/DutaContext';
import { StepsProvider } from '@/context/StepsContext';
import { FamilyProvider } from '@/context/FamilyContext';
import { ReminderInboxProvider } from '@/context/ReminderInboxContext';
import { ClerkIdentityBridge, DemoIdentityProvider, IS_DEMO_BUILD } from '@/context/AppIdentityContext';
import { T } from '@/components/ui';
import { palette } from '@/constants/colors';
import { setBaseUrl } from '@workspace/api-client-react';

// Browser requests stay on the preview's own origin so cookies and the Replit
// access gate are shared. Native clients need an absolute API URL instead.
setBaseUrl(Platform.OS !== 'web' && process.env.EXPO_PUBLIC_DOMAIN ? `https://${process.env.EXPO_PUBLIC_DOMAIN}` : null);

SplashScreen.preventAutoHideAsync();

const queryClient = new QueryClient();
const publishableKey = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY ?? '';
const proxyUrl = process.env.EXPO_PUBLIC_CLERK_PROXY_URL || undefined;

function NativeFamilyNotificationRouting() {
  const router = useRouter();
  const navigation = useRootNavigationState();
  const lastResponse = Notifications.useLastNotificationResponse();
  const handledResponse = useRef<string | null>(null);
  useEffect(() => {
    const response = lastResponse;
    if (!navigation?.key || !response || response.notification.request.content.data?.type !== 'family-nudge') return;
    const id = response.notification.request.identifier;
    if (handledResponse.current === id) return;
    handledResponse.current = id;
    router.navigate('/notifications');
    void Notifications.clearLastNotificationResponseAsync().catch(() => undefined);
  }, [lastResponse, router, navigation?.key]);
  return null;
}

function RootLayoutNav() {
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: palette.white } }}>
      {/* These screens animate their own content. A second native-stack fade
          on top of the image/content fades caused a visible flicker. */}
      <Stack.Screen name="index" options={{ animation: 'none' }} />
      <Stack.Screen name="onboarding" options={{ animation: 'none' }} />
      <Stack.Screen name="login" options={{ animation: 'fade' }} />
      <Stack.Screen name="duta-guide" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen name="notifications" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
    </Stack>
  );
}

function AppProviders() {
  return (
    <QueryClientProvider client={queryClient}>
      <HydrationProvider>
        <DutaProvider>
          <StepsProvider>
            <FamilyProvider>
              <ReminderInboxProvider>
              <GestureHandlerRootView style={{ flex: 1 }}>
                <KeyboardProvider>
                  <StatusBar style="dark" />
                  <RootLayoutNav />
                  {Platform.OS !== 'web' && !IS_DEMO_BUILD ? <NativeFamilyNotificationRouting /> : null}
                </KeyboardProvider>
              </GestureHandlerRootView>
              </ReminderInboxProvider>
            </FamilyProvider>
          </StepsProvider>
        </DutaProvider>
      </HydrationProvider>
    </QueryClientProvider>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Fredoka_300Light,
    Fredoka_400Regular,
    Fredoka_500Medium,
    Fredoka_600SemiBold,
  });

  useEffect(() => {
    if (fontsLoaded || fontError) {
      SplashScreen.hideAsync();
    }
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) return null;

  if (!publishableKey && !IS_DEMO_BUILD) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', padding: 32, backgroundColor: palette.white }}>
        <T w="medium" style={{ fontSize: 22 }}>Konfigurasi login belum lengkap</T>
        <T style={{ color: palette.gray, marginTop: 8 }}>Kunci Clerk tidak ditemukan. Muat ulang aplikasi setelah konfigurasi tersedia.</T>
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <ErrorBoundary>
        {IS_DEMO_BUILD ? (
          <DemoIdentityProvider>
            <AppProviders />
          </DemoIdentityProvider>
        ) : (
          <ClerkProvider publishableKey={publishableKey} tokenCache={tokenCache} proxyUrl={proxyUrl}>
            <ClerkIdentityBridge>
              <AppProviders />
            </ClerkIdentityBridge>
          </ClerkProvider>
        )}
      </ErrorBoundary>
    </SafeAreaProvider>
  );
}
