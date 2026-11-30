import React, { createContext, useContext, useMemo, useState } from 'react';
import { Platform } from 'react-native';
import { useAuth, useUser } from '@clerk/expo';
import { removeFamilyPushDevices } from '@workspace/api-client-react';

const WEB_PREVIEW_DEMO = Platform.OS === 'web' && process.env.EXPO_PUBLIC_WEB_DEMO_MODE === 'true';
export const IS_DEMO_BUILD = WEB_PREVIEW_DEMO ||
  (Platform.OS !== 'web' && process.env.EXPO_PUBLIC_DEMO_MODE === 'true');
export const DEMO_USER_ID = 'demo_satria';
export const DEMO_USER_NAME = 'Satria';

export interface AppIdentityUser {
  firstName: string | null;
  fullName: string | null;
  primaryEmailAddress: { emailAddress: string } | null;
}

interface AppIdentity {
  isLoaded: boolean;
  isSignedIn: boolean;
  userId: string | null;
  user: AppIdentityUser | null;
  isDemo: boolean;
  getToken: () => Promise<string | null>;
  signOut: () => Promise<void>;
  signInDemo: () => void;
}

const IdentityContext = createContext<AppIdentity | null>(null);

export function DemoIdentityProvider({ children }: { children: React.ReactNode }) {
  const [isSignedIn, setIsSignedIn] = useState(WEB_PREVIEW_DEMO);
  const user = useMemo<AppIdentityUser | null>(
    () => isSignedIn
      ? { firstName: DEMO_USER_NAME, fullName: DEMO_USER_NAME, primaryEmailAddress: null }
      : null,
    [isSignedIn],
  );
  const value = useMemo<AppIdentity>(() => ({
    isLoaded: true,
    isSignedIn,
    userId: isSignedIn ? DEMO_USER_ID : null,
    user,
    isDemo: true,
    getToken: async () => null,
    signOut: async () => setIsSignedIn(false),
    signInDemo: () => setIsSignedIn(true),
  }), [isSignedIn, user]);

  return <IdentityContext.Provider value={value}>{children}</IdentityContext.Provider>;
}

export function ClerkIdentityBridge({ children }: { children: React.ReactNode }) {
  const { isLoaded, isSignedIn, userId, getToken, signOut } = useAuth();
  const { user: clerkUser } = useUser();
  const user = useMemo<AppIdentityUser | null>(
    () => clerkUser ? {
      firstName: clerkUser.firstName,
      fullName: clerkUser.fullName,
      primaryEmailAddress: clerkUser.primaryEmailAddress
        ? { emailAddress: clerkUser.primaryEmailAddress.emailAddress }
        : null,
    } : null,
    [clerkUser],
  );
  const value = useMemo<AppIdentity>(() => ({
    isLoaded,
    isSignedIn: Boolean(isSignedIn),
    userId: userId ?? null,
    user,
    isDemo: false,
    getToken,
    signOut: async () => {
      // Revoke push routing while the authenticated session still exists.
      // Do not report a successful logout if revocation failed offline.
      await removeFamilyPushDevices();
      await signOut();
    },
    signInDemo: () => {},
  }), [getToken, isLoaded, isSignedIn, signOut, user, userId]);

  return <IdentityContext.Provider value={value}>{children}</IdentityContext.Provider>;
}

export function useAppIdentity() {
  const context = useContext(IdentityContext);
  if (!context) throw new Error('useAppIdentity must be used within an identity provider');
  return context;
}
